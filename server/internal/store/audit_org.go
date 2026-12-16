package store

import (
	"context"
	"encoding/json"
	"reflect"
	"slices"
	"strconv"

	"github.com/jackc/pgx/v5"
)

func orgAuditSnapshot(ctx context.Context, tx pgx.Tx, module string, id int64) (string, json.RawMessage, error) {
	var query string
	switch module {
	case "departments":
		query = `SELECT name,jsonb_build_object('name',name,'parentId',parent_id,'position',position) FROM departments WHERE id=$1`
	case "users":
		// No username, credentials, email, or profile information.
		query = `SELECT name,jsonb_build_object('name',name,'departmentId',department_id,'enabled',enabled,
			'roleIds',ARRAY(SELECT role_id FROM user_roles WHERE user_id=users.id ORDER BY role_id))
			FROM users WHERE id=$1`
	case "roles":
		query = `SELECT name,jsonb_build_object('name',name,'grants',COALESCE(
			(SELECT jsonb_agg(jsonb_build_object('code',rp.permission_code,'scope',rp.scope,
				'departmentIds',ARRAY(SELECT rd.department_id FROM role_permission_departments rd
					WHERE rd.role_id=rp.role_id AND rd.permission_code=rp.permission_code ORDER BY rd.department_id))
				ORDER BY rp.permission_code)
			FROM role_permissions rp WHERE rp.role_id=roles.id),'[]'::jsonb)) FROM roles WHERE id=$1`
	default:
		return "", nil, ErrInvalid
	}
	var name string
	var snapshot json.RawMessage
	err := tx.QueryRow(ctx, query, id).Scan(&name, &snapshot)
	return name, snapshot, err
}

func (d *DB) auditedOrgChange(ctx context.Context, actor Principal, module, operation string, id *int64, action func(pgx.Tx) error) error {
	return d.orgChange(ctx, actor, module+"."+operation, func(tx pgx.Tx) error {
		var name string
		var before, after any
		type flags struct {
			Enabled bool    `json:"enabled"`
			RoleIDs []int64 `json:"roleIds"`
			Grants  []Grant `json:"grants"`
		}
		var previous, next flags
		readSnapshot := func(values *flags) (any, error) {
			n, snap, err := orgAuditSnapshot(ctx, tx, module, *id)
			if err != nil {
				return nil, err
			}
			name = n
			if err := json.Unmarshal(snap, values); err != nil {
				return nil, err
			}
			return snap, nil
		}
		var err error
		if operation != "create" {
			before, err = readSnapshot(&previous)
			if err != nil {
				return err
			}
		}
		if err = action(tx); err != nil {
			return err
		}
		if operation != "delete" {
			after, err = readSnapshot(&next)
			if err != nil {
				return err
			}
		}
		change := operation
		if module == "users" && operation == "update" && previous.Enabled != next.Enabled {
			change = "disable"
			if next.Enabled {
				change = "enable"
			}
		}
		permissionChanged := !slices.Equal(previous.RoleIDs, next.RoleIDs) ||
			(len(previous.Grants)+len(next.Grants) > 0 && !reflect.DeepEqual(previous.Grants, next.Grants))
		return recordAudit(ctx, tx, actor, module, change, strconv.FormatInt(*id, 10), name, before, after, permissionChanged)
	})
}
