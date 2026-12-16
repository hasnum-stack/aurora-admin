package api

import (
	"encoding/json"
	"fmt"
	"testing"
)

func TestAppearanceInput(t *testing.T) {
	for id, primary := range map[string]string{
		"aurora": "#3E63EC",
		"ocean":  "#0D9488",
		"forest": "#2E7D52",
		"nebula": "#7856D8",
		"amber":  "#C76A18",
	} {
		for _, opacity := range []float64{0, 0.12, 0.30} {
			data := fmt.Sprintf(`{"themeBackgroundId":%q,"backgroundOpacity":%g,"theme":{"colorPrimary":%q}}`, id, opacity, primary)
			value, ok := appearanceInput(json.RawMessage(data))
			if !ok || value.ThemeBackgroundID != id || value.BackgroundOpacity != opacity || value.Theme.ColorPrimary != primary {
				t.Errorf("did not preserve valid input: %s, value=%#v", data, value)
			}
		}
	}

	valid := `{"themeBackgroundId":"aurora","backgroundOpacity":0,"theme":{"colorPrimary":"#3E63EC"}}`
	cases := map[string]string{
		"null object":      `null`,
		"array":            `[]`,
		"missing opacity":  `{"themeBackgroundId":"aurora","theme":{"colorPrimary":"#3E63EC"}}`,
		"null opacity":     `{"themeBackgroundId":"aurora","backgroundOpacity":null,"theme":{"colorPrimary":"#3E63EC"}}`,
		"quoted opacity":   `{"themeBackgroundId":"aurora","backgroundOpacity":"0","theme":{"colorPrimary":"#3E63EC"}}`,
		"excess opacity":   `{"themeBackgroundId":"aurora","backgroundOpacity":0.31,"theme":{"colorPrimary":"#3E63EC"}}`,
		"negative opacity": `{"themeBackgroundId":"aurora","backgroundOpacity":-0.01,"theme":{"colorPrimary":"#3E63EC"}}`,
		"unknown preset":   `{"themeBackgroundId":"city","backgroundOpacity":0,"theme":{"colorPrimary":"#3E63EC"}}`,
		"null preset":      `{"themeBackgroundId":null,"backgroundOpacity":0,"theme":{"colorPrimary":"#3E63EC"}}`,
		"null theme":       `{"themeBackgroundId":"aurora","backgroundOpacity":0,"theme":null}`,
		"missing color":    `{"themeBackgroundId":"aurora","backgroundOpacity":0,"theme":{}}`,
		"null color":       `{"themeBackgroundId":"aurora","backgroundOpacity":0,"theme":{"colorPrimary":null}}`,
		"wrong pair":       `{"themeBackgroundId":"aurora","backgroundOpacity":0,"theme":{"colorPrimary":"#0D9488"}}`,
		"other token":      `{"themeBackgroundId":"aurora","backgroundOpacity":0,"theme":{"colorPrimary":"#3E63EC","borderRadius":10}}`,
		"unknown field":    `{"userId":10,` + valid[1:],
		"wrong-case field": `{"ThemeBackgroundId":"aurora","backgroundOpacity":0,"theme":{"colorPrimary":"#3E63EC"}}`,
		"duplicate field":  `{"backgroundOpacity":0.12,` + valid[1:],
		"duplicate token":  `{"themeBackgroundId":"aurora","backgroundOpacity":0,"theme":{"colorPrimary":"#3E63EC","colorPrimary":"#3E63EC"}}`,
	}
	for name, body := range cases {
		t.Run(name, func(t *testing.T) {
			if _, ok := appearanceInput(json.RawMessage(body)); ok {
				t.Fatal("invalid input accepted")
			}
		})
	}
}
