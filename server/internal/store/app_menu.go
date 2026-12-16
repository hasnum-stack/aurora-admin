package store

import "context"

func visibleAppMenu(nodes []AppMenuNode, apps []FormApp, admin bool) []AppMenuNode {
	names := make(map[int64]string, len(apps))
	for _, app := range apps {
		if app.Version > 0 {
			names[app.ID] = app.Name
		}
	}
	var walk func([]AppMenuNode) []AppMenuNode
	walk = func(nodes []AppMenuNode) []AppMenuNode {
		out := make([]AppMenuNode, 0, len(nodes))
		for _, node := range nodes {
			if node.AppID != nil {
				if name, ok := names[*node.AppID]; ok {
					node.Name = name
					out = append(out, node)
				}
				continue
			}
			node.Children = walk(node.Children)
			if admin || len(node.Children) > 0 {
				out = append(out, node)
			}
		}
		return out
	}
	return walk(nodes)
}

func validateAppMenu(nodes []AppMenuNode) (int, []int64, error) {
	if nodes == nil {
		return 0, nil, appInvalid("菜单必须为列表")
	}
	ids, appIDs, count := map[string]bool{}, map[int64]bool{}, 0
	var apps []int64
	var walk func([]AppMenuNode, int) error
	walk = func(nodes []AppMenuNode, depth int) error {
		for _, node := range nodes {
			count++
			if depth > 3 || count > 200 || !validFormKey(node.ID) || ids[node.ID] || !validAppText(node.Name, 1, 60) {
				return appInvalid("菜单最多三级、200 个节点，且节点编号不得重复")
			}
			ids[node.ID] = true
			if node.AppID != nil {
				id := *node.AppID
				if id < 1 || appIDs[id] || len(node.Children) != 0 {
					return appInvalid("同一个应用只能挂一次，应用下面不能添加子菜单")
				}
				appIDs[id], apps = true, append(apps, id)
			}
			if err := walk(node.Children, depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	err := walk(nodes, 1)
	return count, apps, err
}

type menuAuditMeta struct {
	Revision  int64 `json:"revision"`
	NodeCount int   `json:"nodeCount"`
}

func (d *DB) SaveAppMenu(ctx context.Context, actor Principal, revision int64, nodes []AppMenuNode) (AppCatalog, error) {
	count, appIDs, err := validateAppMenu(nodes)
	if err != nil {
		return AppCatalog{}, err
	}
	tx, err := d.appChange(ctx)
	if err != nil {
		return AppCatalog{}, err
	}
	defer tx.Rollback(ctx)
	if err = requireAppAdmin(ctx, tx, actor); err != nil {
		return AppCatalog{}, err
	}
	var actual int64
	var previous []AppMenuNode
	if err = tx.QueryRow(ctx, `SELECT revision,menu FROM app_menu WHERE singleton FOR UPDATE`).Scan(&actual, &previous); err != nil {
		return AppCatalog{}, err
	}
	if revision != actual {
		return AppCatalog{}, ErrAppConflict
	}
	if len(appIDs) > 0 {
		var found int
		if err = tx.QueryRow(ctx, `SELECT count(*) FROM form_apps WHERE id=ANY($1) AND published_version IS NOT NULL`, appIDs).Scan(&found); err != nil {
			return AppCatalog{}, err
		}
		if found != len(appIDs) {
			return AppCatalog{}, appInvalid("只能将已发布的应用添加到菜单")
		}
	}
	tag, err := tx.Exec(ctx, `UPDATE app_menu SET menu=$1,revision=revision+1 WHERE singleton AND menu IS DISTINCT FROM $1`, nodes)
	if err != nil {
		return AppCatalog{}, err
	}
	if tag.RowsAffected() != 0 {
		before, _, err := validateAppMenu(previous)
		if err != nil {
			return AppCatalog{}, err
		}
		if err = recordAudit(ctx, tx, actor, "app_menu", "update", "dynamic", "应用菜单",
			menuAuditMeta{actual, before}, menuAuditMeta{actual + 1, count}, false); err != nil {
			return AppCatalog{}, err
		}
	}
	catalog, err := appCatalog(ctx, tx, actor.ID, true)
	if err != nil {
		return AppCatalog{}, err
	}
	return catalog, tx.Commit(ctx)
}
