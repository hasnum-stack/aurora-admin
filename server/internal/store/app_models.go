package store

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"regexp"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

var ErrAppConflict = errors.New("内容已更新，请刷新后再试")

var appIconPattern = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9_-]{0,39}$`)
var formKeyPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)
var layoutKeyPattern = regexp.MustCompile(`^[A-Za-z0-9_-]{1,66}$`)

type FormField struct {
	ID          string   `json:"id"`
	Type        string   `json:"type"`
	Label       string   `json:"label"`
	Required    bool     `json:"required"`
	Placeholder string   `json:"placeholder,omitempty"`
	Options     []string `json:"options,omitempty"`
}

type AppGrant struct {
	RoleID int64  `json:"roleId"`
	Access string `json:"access"`
}

type LayoutNode struct {
	ID       string       `json:"id"`
	Type     string       `json:"type"`
	FieldID  string       `json:"fieldId,omitempty"`
	Title    string       `json:"title,omitempty"`
	Children []LayoutNode `json:"children,omitempty"`
}

// Keep container children as [] on the wire even when empty, while fields stay leaves.
func (node LayoutNode) MarshalJSON() ([]byte, error) {
	type plain LayoutNode
	var children *[]LayoutNode
	if node.Type != "field" {
		list := node.Children
		if list == nil {
			list = []LayoutNode{}
		}
		children = &list
	}
	return json.Marshal(struct {
		plain
		Children *[]LayoutNode `json:"children,omitempty"`
	}{plain: plain(node), Children: children})
}

type LayoutRoot struct {
	ID       string       `json:"id"`
	Type     string       `json:"type"`
	Children []LayoutNode `json:"children"`
}

type FormSchema struct {
	Fields []FormField `json:"fields"`
	Layout LayoutRoot  `json:"layout"`
}

type AppInput struct {
	Name        string      `json:"name"`
	Icon        string      `json:"icon"`
	Description string      `json:"description"`
	Draft       []FormField `json:"draft"`
	DraftLayout *LayoutRoot `json:"draftLayout,omitempty"`
	Revision    int64       `json:"revision,omitempty"`
}

type FormApp struct {
	ID          int64        `json:"id"`
	Name        string       `json:"name"`
	Icon        string       `json:"icon"`
	Description string       `json:"description"`
	Revision    int64        `json:"revision"`
	Version     int          `json:"version"`
	Dirty       bool         `json:"dirty"`
	Access      string       `json:"access"`
	Fields      []FormField  `json:"fields"`
	Layout      LayoutRoot   `json:"layout"`
	Draft       *[]FormField `json:"draft,omitempty"`
	DraftLayout *LayoutRoot  `json:"draftLayout,omitempty"`
	Grants      *[]AppGrant  `json:"grants,omitempty"`
	UpdatedAt   time.Time    `json:"updatedAt"`
}

type AppMenuNode struct {
	ID       string        `json:"id"`
	Name     string        `json:"name"`
	AppID    *int64        `json:"appId,omitempty"`
	Children []AppMenuNode `json:"children,omitempty"`
}

type AppCatalog struct {
	Apps         []FormApp     `json:"apps"`
	Menu         []AppMenuNode `json:"menu"`
	MenuRevision int64         `json:"menuRevision"`
}

type FormRecord struct {
	ID          int64                      `json:"id"`
	Version     int                        `json:"version"`
	Revision    int64                      `json:"revision"`
	Values      map[string]json.RawMessage `json:"values"`
	CreatorName string                     `json:"creatorName"`
	CreatedAt   time.Time                  `json:"createdAt"`
	UpdatedAt   time.Time                  `json:"updatedAt"`
	Fields      []FormField                `json:"fields"`
	Layout      LayoutRoot                 `json:"layout"`
}

type RecordInput struct {
	Version  int                        `json:"version"`
	Revision int64                      `json:"revision,omitempty"`
	Values   map[string]json.RawMessage `json:"values"`
}

type RecordPage struct {
	Items []FormRecord `json:"items"`
	Total int64        `json:"total"`
}

func appInvalid(reason string) error { return fmt.Errorf("%w：%s", ErrInvalid, reason) }

func validAppText(s string, min, max int) bool {
	return utf8.ValidString(s) && !strings.ContainsRune(s, 0) && utf8.RuneCountInString(s) >= min && utf8.RuneCountInString(s) <= max
}

func validFormKey(s string) bool {
	return formKeyPattern.MatchString(s) && s != "__proto__" && s != "constructor" && s != "prototype"
}

func defaultFormLayout(fields []FormField) LayoutRoot {
	root := LayoutRoot{ID: "root", Type: "root", Children: make([]LayoutNode, 0, len(fields))}
	for _, field := range fields {
		root.Children = append(root.Children, LayoutNode{ID: "f-" + field.ID, Type: "field", FieldID: field.ID})
	}
	return root
}

const (
	maxLayoutNodes   = 100
	maxLayoutDepth   = 8
	maxLayoutColumns = 4
	maxLayoutTabs    = 8
)

func normalizeLayout(root *LayoutRoot, fieldIDs map[string]bool) error {
	if root.ID != "root" || root.Type != "root" || root.Children == nil {
		return appInvalid("表单布局必须包含根节点")
	}
	nodes := map[string]bool{"root": true, "__proto__": true, "constructor": true, "prototype": true}
	seenFields := make(map[string]bool, len(fieldIDs))
	count := 0
	var walk func([]LayoutNode, string, int) error
	walk = func(children []LayoutNode, parent string, depth int) error {
		for i := range children {
			node := &children[i]
			count++
			if count > maxLayoutNodes || depth > maxLayoutDepth || !layoutKeyPattern.MatchString(node.ID) || nodes[node.ID] {
				return appInvalid("布局节点重复、无效、过多或嵌套过深")
			}
			nodes[node.ID] = true
			switch parent {
			case "row":
				if node.Type != "col" {
					return appInvalid("行布局只能包含列")
				}
			case "tabs":
				if node.Type != "tab" {
					return appInvalid("标签页布局只能包含标签页")
				}
			default:
				if node.Type == "col" || node.Type == "tab" {
					return appInvalid("列或标签页必须位于对应容器内")
				}
			}
			if node.Type == "field" {
				if len(node.Children) != 0 || node.Title != "" || !fieldIDs[node.FieldID] || seenFields[node.FieldID] {
					return appInvalid("布局节点或字段引用无效")
				}
				seenFields[node.FieldID] = true
				node.Children = nil
				continue
			}
			if node.FieldID != "" {
				return appInvalid("容器不能引用字段")
			}
			switch node.Type {
			case "row":
				if len(node.Children) < 1 || len(node.Children) > maxLayoutColumns {
					return appInvalid("每行需要 1 至 4 列")
				}
			case "tabs":
				if len(node.Children) < 1 || len(node.Children) > maxLayoutTabs {
					return appInvalid("每组需要 1 至 8 个标签页")
				}
			case "card", "tab":
				node.Title = strings.TrimSpace(node.Title)
				if !validAppText(node.Title, 1, 40) {
					return appInvalid("卡片或标签页名称须为 1 至 40 字")
				}
			case "col":
			default:
				return appInvalid("不支持此布局节点")
			}
			if node.Type != "card" && node.Type != "tab" && node.Title != "" {
				return appInvalid("此布局不支持标题")
			}
			if node.Children == nil {
				node.Children = []LayoutNode{}
			}
			if err := walk(node.Children, node.Type, depth+1); err != nil {
				return err
			}
		}
		return nil
	}
	if err := walk(root.Children, root.Type, 1); err != nil {
		return err
	}
	if len(seenFields) != len(fieldIDs) {
		return appInvalid("每个字段必须在布局中恰好出现一次")
	}
	return nil
}

func normalizeApp(input *AppInput) error {
	input.Name, input.Description = strings.TrimSpace(input.Name), strings.TrimSpace(input.Description)
	if !validAppText(input.Name, 1, 60) || !validAppText(input.Description, 0, 240) || !appIconPattern.MatchString(input.Icon) {
		return appInvalid("请检查应用名称、图标及说明")
	}
	if input.Draft == nil || len(input.Draft) > 40 {
		return appInvalid("请提供字段列表，最多 40 个字段")
	}
	ids, labels := make(map[string]bool), make(map[string]bool)
	for i := range input.Draft {
		f := &input.Draft[i]
		f.Label, f.Placeholder = strings.TrimSpace(f.Label), strings.TrimSpace(f.Placeholder)
		if !validFormKey(f.ID) || ids[f.ID] || !validAppText(f.Label, 1, 40) || labels[f.Label] || !validAppText(f.Placeholder, 0, 100) {
			return appInvalid("字段编号和名称须有效且各不重复")
		}
		ids[f.ID], labels[f.Label] = true, true
		switch f.Type {
		case "text", "number", "date":
			if len(f.Options) != 0 {
				return appInvalid("只有下拉字段可配置选项")
			}
			f.Options = nil
		case "select":
			if len(f.Options) == 0 || len(f.Options) > 30 {
				return appInvalid("每个下拉字段需要 1 至 30 个选项")
			}
			options := make(map[string]bool)
			for j, raw := range f.Options {
				o := strings.TrimSpace(raw)
				if !validAppText(o, 1, 60) || options[o] {
					return appInvalid("下拉选项不能为空或重复，且最多 60 字")
				}
				options[o], f.Options[j] = true, o
			}
		default:
			return appInvalid("不支持此字段类型")
		}
	}
	if input.DraftLayout == nil {
		root := defaultFormLayout(input.Draft)
		input.DraftLayout = &root
	}
	return normalizeLayout(input.DraftLayout, ids)
}

func normalizeGrants(grants []AppGrant) error {
	if grants == nil || len(grants) > 100 {
		return appInvalid("请检查角色授权")
	}
	seen := make(map[int64]bool, len(grants))
	for _, grant := range grants {
		if grant.RoleID < 1 || seen[grant.RoleID] || grant.Access != "read" && grant.Access != "write" {
			return appInvalid("角色不可重复，权限仅支持只读和可编辑")
		}
		seen[grant.RoleID] = true
	}
	slices.SortFunc(grants, func(a, b AppGrant) int {
		if a.RoleID < b.RoleID {
			return -1
		}
		if a.RoleID > b.RoleID {
			return 1
		}
		return 0
	})
	return nil
}

func recordValues(fields []FormField, requested map[string]json.RawMessage) (map[string]json.RawMessage, error) {
	if requested == nil || len(requested) > len(fields) {
		return nil, appInvalid("请提交当前表单版本的字段")
	}
	out := make(map[string]json.RawMessage, len(requested))
	known := make(map[string]bool, len(fields))
	for _, f := range fields {
		known[f.ID] = true
		var value any
		if raw, ok := requested[f.ID]; ok {
			if err := json.Unmarshal(raw, &value); err != nil {
				return nil, appInvalid("字段值不是有效的 JSON")
			}
		}
		if s, ok := value.(string); ok && strings.TrimSpace(s) == "" {
			value = nil
		}
		if value == nil {
			if f.Required {
				return nil, appInvalid("请填写必填字段：" + f.Label)
			}
			continue
		}
		valid := false
		switch f.Type {
		case "text":
			s, ok := value.(string)
			valid = ok && validAppText(s, 1, 500)
		case "number":
			n, ok := value.(float64)
			valid = ok && math.Abs(n) <= 9007199254740991
		case "select":
			s, ok := value.(string)
			valid = ok && slices.Contains(f.Options, s)
		case "date":
			s, ok := value.(string)
			date, err := time.Parse(time.DateOnly, s)
			valid = ok && err == nil && date.Year() > 0 && date.Format(time.DateOnly) == s
		}
		if !valid {
			return nil, appInvalid("字段值不符合要求：" + f.Label)
		}
		out[f.ID] = requested[f.ID]
	}
	for key := range requested {
		if !known[key] {
			return nil, appInvalid("不能提交表单版本外的字段")
		}
	}
	return out, nil
}
