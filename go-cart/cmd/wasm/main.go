//go:build js && wasm

package main

import (
	"encoding/json"
	"syscall/js"

	cart "trv-cart-wasm"
)

type result struct {
	OK    bool          `json:"ok"`
	Error string        `json:"error,omitempty"`
	State cart.Snapshot `json:"state"`
}

func encode(r result) string {
	b, _ := json.Marshal(r)
	return string(b)
}

func main() {
	c := cart.New(cart.Catalog)

	api := js.Global().Get("Object").New()

	api.Set("hydrate", js.FuncOf(func(_ js.Value, args []js.Value) any {
		var saved cart.SavedState
		if len(args) > 0 && args[0].Type() == js.TypeString {
			_ = json.Unmarshal([]byte(args[0].String()), &saved)
		}
		return encode(result{OK: true, State: c.Hydrate(saved)})
	}))

	api.Set("getState", js.FuncOf(func(_ js.Value, _ []js.Value) any {
		return encode(result{OK: true, State: c.Snapshot()})
	}))

	api.Set("addItem", js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return encode(result{OK: false, Error: "Не указан товар.", State: c.Snapshot()})
		}
		id := args[0].String()
		qty := 1
		if len(args) >= 2 && args[1].Type() == js.TypeNumber {
			qty = args[1].Int()
		}
		snap, err := c.AddItem(id, qty)
		if err != nil {
			return encode(result{OK: false, Error: err.Error(), State: snap})
		}
		return encode(result{OK: true, State: snap})
	}))

	api.Set("setQty", js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 2 {
			return encode(result{OK: false, Error: "Не указаны параметры.", State: c.Snapshot()})
		}
		snap, err := c.SetItemQty(args[0].String(), args[1].Int())
		if err != nil {
			return encode(result{OK: false, Error: err.Error(), State: snap})
		}
		return encode(result{OK: true, State: snap})
	}))

	api.Set("removeItem", js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return encode(result{OK: true, State: c.Snapshot()})
		}
		return encode(result{OK: true, State: c.RemoveItem(args[0].String())})
	}))

	api.Set("clear", js.FuncOf(func(_ js.Value, _ []js.Value) any {
		return encode(result{OK: true, State: c.Clear()})
	}))

	api.Set("setPayment", js.FuncOf(func(_ js.Value, args []js.Value) any {
		if len(args) < 1 {
			return encode(result{OK: false, Error: cart.ErrInvalidPayment.Error(), State: c.Snapshot()})
		}
		snap, err := c.SetPayment(args[0].String())
		if err != nil {
			return encode(result{OK: false, Error: err.Error(), State: snap})
		}
		return encode(result{OK: true, State: snap})
	}))

	api.Set("applyPromo", js.FuncOf(func(_ js.Value, args []js.Value) any {
		code := ""
		if len(args) >= 1 && args[0].Type() == js.TypeString {
			code = args[0].String()
		}
		snap, err := c.ApplyPromo(code)
		if err != nil {
			return encode(result{OK: false, Error: err.Error(), State: snap})
		}
		return encode(result{OK: true, State: snap})
	}))

	api.Set("removePromo", js.FuncOf(func(_ js.Value, _ []js.Value) any {
		return encode(result{OK: true, State: c.RemovePromo()})
	}))

	js.Global().Set("TRVGoCart", api)
	select {}
}
