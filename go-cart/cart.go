package cart

import (
	"errors"
	"fmt"
	"math"
	"strings"
)

var (
	ErrProductNotFound    = errors.New("Товар не найден.")
	ErrProductUnavailable = errors.New("Товара нет в наличии.")
	ErrInvalidQuantity    = errors.New("Количество должно быть больше нуля.")
	ErrStockExceeded      = errors.New("На складе недостаточно экземпляров.")
	ErrInvalidPayment     = errors.New("Неверный способ оплаты.")
	ErrEmptyPromo         = errors.New("Введите промокод.")
	ErrUnknownPromo       = errors.New("Такого промокода нет.")
)

type PromoMinTotalError struct {
	Code     string
	MinTotal int
}

func (e PromoMinTotalError) Error() string {
	return fmt.Sprintf("Промокод %s действует для заказа от %s.", e.Code, FormatRubles(e.MinTotal))
}

type Item struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Price    int    `json:"price"`
	Image    string `json:"image"`
	Alt      string `json:"alt"`
	Scale    string `json:"scale"`
	Material string `json:"material"`
	Qty      int    `json:"qty"`
}

type SavedItem struct {
	ID  string `json:"id"`
	Qty int    `json:"qty"`
}

type SavedState struct {
	Items   []SavedItem `json:"items"`
	Payment string      `json:"payment"`
	Promo   string      `json:"promo"`
}

type Snapshot struct {
	Items        []Item `json:"items"`
	Count        int    `json:"count"`
	Payment      string `json:"payment"`
	Promo        string `json:"promo"`
	PromoPercent int    `json:"promoPercent"`
	PromoActive  bool   `json:"promoActive"`
	PromoMessage string `json:"promoMessage,omitempty"`
	Subtotal     int    `json:"subtotal"`
	Saved        int    `json:"saved"`
	Total        int    `json:"total"`
	Due          int    `json:"due"`
}

type Cart struct {
	catalog map[string]Product
	items   []Item
	payment string
	promo   string
}

func New(catalog map[string]Product) *Cart {
	if catalog == nil {
		catalog = Catalog
	}
	return &Cart{
		catalog: catalog,
		payment: "full",
	}
}

func (c *Cart) Hydrate(saved SavedState) Snapshot {
	c.items = nil
	if saved.Payment == "deposit" {
		c.payment = "deposit"
	} else {
		c.payment = "full"
	}

	for _, it := range saved.Items {
		if it.Qty <= 0 {
			continue
		}
		p, ok := c.catalog[it.ID]
		if !ok || !p.Available() {
			continue
		}
		qty := it.Qty
		if !p.Preorder && qty > p.Stock {
			qty = p.Stock
		}
		if qty <= 0 {
			continue
		}
		c.items = append(c.items, Item{
			ID:       p.ID,
			Name:     p.Name,
			Price:    p.EffectivePrice(),
			Image:    p.Image,
			Alt:      p.Alt,
			Scale:    p.Scale,
			Material: p.Material,
			Qty:      qty,
		})
	}

	code := strings.ToUpper(strings.TrimSpace(saved.Promo))
	if _, ok := PromoCodes[code]; ok {
		c.promo = code
	} else {
		c.promo = ""
	}
	return c.Snapshot()
}

func (c *Cart) AddItem(productID string, qty int) (Snapshot, error) {
	if qty <= 0 {
		return c.Snapshot(), ErrInvalidQuantity
	}
	p, ok := c.catalog[productID]
	if !ok {
		return c.Snapshot(), ErrProductNotFound
	}
	if !p.Available() {
		return c.Snapshot(), ErrProductUnavailable
	}

	for i := range c.items {
		if c.items[i].ID == productID {
			nextQty := c.items[i].Qty + qty
			if !p.Preorder && nextQty > p.Stock {
				return c.Snapshot(), ErrStockExceeded
			}
			c.items[i].Qty = nextQty
			return c.Snapshot(), nil
		}
	}

	if !p.Preorder && qty > p.Stock {
		return c.Snapshot(), ErrStockExceeded
	}
	c.items = append(c.items, Item{
		ID:       p.ID,
		Name:     p.Name,
		Price:    p.EffectivePrice(),
		Image:    p.Image,
		Alt:      p.Alt,
		Scale:    p.Scale,
		Material: p.Material,
		Qty:      qty,
	})
	return c.Snapshot(), nil
}

func (c *Cart) SetItemQty(productID string, qty int) (Snapshot, error) {
	if qty <= 0 {
		c.removeItem(productID)
		return c.Snapshot(), nil
	}
	p, ok := c.catalog[productID]
	if !ok {
		return c.Snapshot(), ErrProductNotFound
	}
	if !p.Preorder && qty > p.Stock {
		return c.Snapshot(), ErrStockExceeded
	}
	for i := range c.items {
		if c.items[i].ID == productID {
			c.items[i].Qty = qty
			return c.Snapshot(), nil
		}
	}
	if !p.Available() {
		return c.Snapshot(), ErrProductUnavailable
	}
	c.items = append(c.items, Item{
		ID:       p.ID,
		Name:     p.Name,
		Price:    p.EffectivePrice(),
		Image:    p.Image,
		Alt:      p.Alt,
		Scale:    p.Scale,
		Material: p.Material,
		Qty:      qty,
	})
	return c.Snapshot(), nil
}

func (c *Cart) RemoveItem(productID string) Snapshot {
	c.removeItem(productID)
	return c.Snapshot()
}

func (c *Cart) Clear() Snapshot {
	c.items = nil
	c.promo = ""
	return c.Snapshot()
}

func (c *Cart) SetPayment(mode string) (Snapshot, error) {
	if mode != "full" && mode != "deposit" {
		return c.Snapshot(), ErrInvalidPayment
	}
	c.payment = mode
	return c.Snapshot(), nil
}

func (c *Cart) ApplyPromo(rawCode string) (Snapshot, error) {
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	if code == "" {
		return c.Snapshot(), ErrEmptyPromo
	}
	rule, ok := PromoCodes[code]
	if !ok {
		return c.Snapshot(), ErrUnknownPromo
	}
	if calcSubtotal(c.items) < rule.MinTotal {
		return c.Snapshot(), PromoMinTotalError{Code: code, MinTotal: rule.MinTotal}
	}
	c.promo = code
	snap := c.Snapshot()
	snap.PromoMessage = fmt.Sprintf("Промокод применён: скидка %d%%.", rule.Percent)
	return snap, nil
}

func (c *Cart) RemovePromo() Snapshot {
	c.promo = ""
	return c.Snapshot()
}

func (c *Cart) removeItem(productID string) {
	out := c.items[:0]
	for _, it := range c.items {
		if it.ID != productID {
			out = append(out, it)
		}
	}
	c.items = out
}

func calcSubtotal(items []Item) int {
	sum := 0
	for _, it := range items {
		sum += it.Price * it.Qty
	}
	return sum
}

func (c *Cart) Snapshot() Snapshot {
	items := make([]Item, len(c.items))
	copy(items, c.items)

	count := 0
	for _, it := range items {
		count += it.Qty
	}

	subtotal := calcSubtotal(items)
	rule, hasRule := PromoCodes[c.promo]
	promoActive := hasRule && subtotal > 0 && subtotal >= rule.MinTotal

	saved := 0
	promoPercent := 0
	promoMessage := ""
	if promoActive {
		promoPercent = rule.Percent
		saved = int(math.Round(float64(subtotal*rule.Percent) / 100.0))
	} else if hasRule && c.promo != "" && subtotal > 0 {
		promoMessage = fmt.Sprintf("Промокод %s не действует: сумма заказа меньше %s.", c.promo, FormatRubles(rule.MinTotal))
	}

	total := subtotal - saved
	due := total
	if c.payment == "deposit" {
		due = int(math.Round(float64(total) * DepositRate))
	}

	return Snapshot{
		Items:        items,
		Count:        count,
		Payment:      c.payment,
		Promo:        c.promo,
		PromoPercent: promoPercent,
		PromoActive:  promoActive,
		PromoMessage: promoMessage,
		Subtotal:     subtotal,
		Saved:        saved,
		Total:        total,
		Due:          due,
	}
}

func FormatRubles(v int) string {
	s := fmt.Sprintf("%d", v)
	n := len(s)
	if n <= 3 {
		return s + "\u00a0₽"
	}
	var b strings.Builder
	rem := n % 3
	if rem > 0 {
		b.WriteString(s[:rem])
		b.WriteString("\u00a0")
	}
	for i := rem; i < n; i += 3 {
		if i > rem {
			b.WriteString("\u00a0")
		}
		b.WriteString(s[i : i+3])
	}
	b.WriteString("\u00a0₽")
	return b.String()
}
