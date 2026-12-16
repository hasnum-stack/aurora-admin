package store

type ProjectInput struct {
	OwnerID      int64  `json:"ownerId"`
	DepartmentID int64  `json:"departmentId"`
	Name         string `json:"name"`
	Owner        string `json:"owner"`
	Team         string `json:"team"`
	Status       string `json:"status"`
	Progress     int    `json:"progress"`
	Deadline     string `json:"deadline"`
}

type Project struct {
	ID    string `json:"id"`
	Code  string `json:"code"`
	Color string `json:"color"`
	ProjectInput
}

type ProjectQuery struct {
	Q, Status, Team string
	DepartmentID    int64
}

type Member struct {
	ID           int64  `json:"id"`
	DepartmentID int64  `json:"departmentId"`
	Name         string `json:"name"`
	Role         string `json:"role"`
	Team         string `json:"team"`
	Color        string `json:"color"`
	Email        string `json:"email"`
	Status       string `json:"status"`
}

type Activity struct {
	Name   string `json:"name"`
	Action string `json:"action"`
	Color  string `json:"color"`
	Time   string `json:"time"`
}

type TrendPoint struct {
	Date      string `json:"date"`
	Created   int    `json:"created"`
	Completed int    `json:"completed"`
}
