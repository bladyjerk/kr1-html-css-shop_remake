package cart

import "testing"

func TestEffectivePrices(t *testing.T) {
	if got := Catalog["mohg"].EffectivePrice(); got != 53958 {
		t.Fatalf("mohg = %d, want 53958", got)
	}
	if got := Catalog["messmer"].EffectivePrice(); got != 98532 {
		t.Fatalf("messmer = %d, want 98532", got)
	}
	if got := Catalog["malenia"].EffectivePrice(); got != 118680 {
		t.Fatalf("malenia = %d, want 118680", got)
	}
}

func TestCartRulesAndHydrate(t *testing.T) {
	c := New(Catalog)

	snap, err := c.AddItem("mohg", 1)
	if err != nil {
		t.Fatalf("AddItem mohg: %v", err)
	}
	if snap.Count != 1 || snap.Subtotal != 53958 {
		t.Fatalf("unexpected snap: %+v", snap)
	}

	if _, err := c.ApplyPromo("VAULT15"); err == nil {
		t.Fatal("expected VAULT15 to fail below 150000")
	}

	if _, err := c.AddItem("radahn", 1); err != nil {
		t.Fatalf("AddItem radahn: %v", err)
	}
	snap, err = c.ApplyPromo("vault15")
	if err != nil {
		t.Fatalf("ApplyPromo VAULT15: %v", err)
	}
	if !snap.PromoActive || snap.Saved != 34176 || snap.Total != 193662 {
		t.Fatalf("unexpected promo snap: %+v", snap)
	}

	snap, err = c.SetPayment("deposit")
	if err != nil {
		t.Fatalf("SetPayment deposit: %v", err)
	}
	if snap.Due != 48416 {
		t.Fatalf("deposit due = %d, want 48416", snap.Due)
	}

	snap = c.RemoveItem("radahn")
	if snap.PromoActive || snap.Saved != 0 || snap.PromoMessage == "" {
		t.Fatalf("expected VAULT15 inactive after dropping below 150000, got: %+v", snap)
	}

	if _, err := c.AddItem("messmer", 3); err != ErrStockExceeded {
		t.Fatalf("expected ErrStockExceeded, got %v", err)
	}

	// Проверка восстановления из localStorage (с пересчётом цен и ограничением остатка)
	c2 := New(Catalog)
	snap2 := c2.Hydrate(SavedState{
		Items:   []SavedItem{{ID: "messmer", Qty: 10}, {ID: "unknown", Qty: 1}},
		Payment: "deposit",
		Promo:   "RELIC10",
	})
	if snap2.Count != 2 || snap2.Subtotal != 197064 || !snap2.PromoActive || snap2.Saved != 19706 || snap2.Due != 44340 {
		t.Fatalf("unexpected hydrated snap: %+v", snap2)
	}
}
