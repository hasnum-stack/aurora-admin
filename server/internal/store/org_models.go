package store

type Department struct {
	ID       int64  `json:"id"`
	ParentID *int64 `json:"parentId"`
	Name     string `json:"name"`
	Position int    `json:"position"`
}
type Permission struct {
	Code      string `json:"code"`
	Title     string `json:"title"`
	Category  string `json:"category"`
	Scoped    bool   `json:"scoped"`
	AdminOnly bool   `json:"adminOnly"`
}
type Grant struct {
	Code          string  `json:"code"`
	Scope         string  `json:"scope"`
	DepartmentIDs []int64 `json:"departmentIds"`
}
type Role struct {
	ID        int64   `json:"id"`
	Name      string  `json:"name"`
	Note      string  `json:"note"`
	Protected bool    `json:"protected"`
	Grants    []Grant `json:"grants"`
}
type User struct {
	ID           int64   `json:"id"`
	Username     string  `json:"username"`
	Name         string  `json:"name"`
	DepartmentID int64   `json:"departmentId"`
	Enabled      bool    `json:"enabled"`
	HasPassword  bool    `json:"hasPassword"`
	RoleIDs      []int64 `json:"roleIds"`
}
type UserInput struct {
	Username     string  `json:"username"`
	Name         string  `json:"name"`
	DepartmentID int64   `json:"departmentId"`
	Enabled      bool    `json:"enabled"`
	RoleIDs      []int64 `json:"roleIds"`
	Password     string  `json:"password"`
}
type Principal struct {
	ID            int64    `json:"id"`
	Name          string   `json:"name"`
	Username      string   `json:"username"`
	Permissions   []string `json:"permissions"`
	SecurityAdmin bool     `json:"securityAdmin"`
	Avatar        string   `json:"avatar"`
	Notifications bool     `json:"notifications"`
	Version       int64    `json:"-"`
}

func (p Principal) Can(code string) bool {
	for _, permission := range p.Permissions {
		if permission == code {
			return true
		}
	}
	return false
}

type ProjectOptions struct {
	Members     []Member     `json:"members"`
	Departments []Department `json:"departments"`
}
