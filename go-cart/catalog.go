package cart

import "math"

type Product struct {
	ID       string `json:"id"`
	Name     string `json:"name"`
	Subtitle string `json:"subtitle"`
	Studio   string `json:"studio"`
	Price    int    `json:"price"`
	Discount int    `json:"discount"`
	Stock    int    `json:"stock"`
	Preorder bool   `json:"preorder"`
	Edition  int    `json:"edition"`
	Scale    string `json:"scale"`
	Material string `json:"material"`
	Height   int    `json:"height"`
	Image    string `json:"image"`
	Alt      string `json:"alt"`
}

func (p Product) EffectivePrice() int {
	if p.Discount <= 0 {
		return p.Price
	}
	pct := p.Discount
	if pct > 100 {
		pct = 100
	}
	saved := int(math.Round(float64(p.Price*pct) / 100.0))
	return p.Price - saved
}

func (p Product) Available() bool {
	return p.Preorder || p.Stock > 0
}

type PromoRule struct {
	Percent  int
	MinTotal int
}

const DepositRate = 0.25

var PromoCodes = map[string]PromoRule{
	"RELIC10": {Percent: 10, MinTotal: 0},
	"ELDEN5":  {Percent: 5, MinTotal: 0},
	"VAULT15": {Percent: 15, MinTotal: 150000},
}

var CatalogOrder = []string{"malenia", "radahn", "godfrey", "mohg", "maliketh", "messmer"}

var Catalog = map[string]Product{
	"malenia": {
		ID:       "malenia",
		Name:     "Маления, Клинок Микеллы",
		Subtitle: "Богиня гнили",
		Studio:   "DTalon Studio",
		Price:    118680,
		Discount: 0,
		Stock:    3,
		Preorder: false,
		Edition:  500,
		Scale:    "1:4",
		Material: "Смола",
		Height:   68,
		Image:    "images/figures/malenia-1.jpg",
		Alt:      "Расписанная вручную статуя непобеждённой валькирии, восстающей среди алой эонии.",
	},
	"radahn": {
		ID:       "radahn",
		Name:     "Генерал Радан",
		Subtitle: "Покоритель звёзд",
		Studio:   "Sword Wing Studio",
		Price:    173880,
		Discount: 0,
		Stock:    12,
		Preorder: false,
		Edition:  350,
		Scale:    "1:4",
		Material: "Полистоун",
		Height:   82,
		Image:    "images/figures/radahn-1.jpg",
		Alt:      "Расписанная вручную статуя Генерала Радана в прыжке.",
	},
	"godfrey": {
		ID:       "godfrey",
		Name:     "Годфри, первый Лорд Элден",
		Subtitle: "Хоара Лу, воитель",
		Studio:   "Thunder Z Studio",
		Price:    133400,
		Discount: 0,
		Stock:    0,
		Preorder: true,
		Edition:  400,
		Scale:    "1:4",
		Material: "Холодная бронза",
		Height:   72,
		Image:    "images/figures/godfrey-1.jpg",
		Alt:      "Расписанная вручную статуя Годфри, первого Лорда Элден, в масштабе 1:4.",
	},
	"mohg": {
		ID:       "mohg",
		Name:     "Мог, Повелитель крови",
		Subtitle: "Династия Могвинов",
		Studio:   "Geeky Brushers",
		Price:    63480,
		Discount: 15,
		Stock:    20,
		Preorder: false,
		Edition:  800,
		Scale:    "1:6",
		Material: "Смола",
		Height:   38,
		Image:    "images/figures/mohg-1.jpg",
		Alt:      "Расписанная вручную статуя Мога, Повелителя крови.",
	},
	"maliketh": {
		ID:       "maliketh",
		Name:     "Малекит, Чёрный Клинок",
		Subtitle: "Хранитель Предначертанной смерти",
		Studio:   "Ashes Studio",
		Price:    146280,
		Discount: 0,
		Stock:    0,
		Preorder: true,
		Edition:  300,
		Scale:    "1:4",
		Material: "Полистоун",
		Height:   76,
		Image:    "images/figures/maliketh-1.jpg",
		Alt:      "Расписанная вручную статуя Малекита, Чёрного Клинка.",
	},
	"messmer": {
		ID:       "messmer",
		Name:     "Мессмер Колосажатель",
		Subtitle: "Сын Марики",
		Studio:   "Hundian Studio",
		Price:    109480,
		Discount: 10,
		Stock:    2,
		Preorder: false,
		Edition:  450,
		Scale:    "1:6",
		Material: "Смола",
		Height:   46,
		Image:    "images/figures/messmer-1.jpg",
		Alt:      "Расписанная вручную статуя Мессмера Колосажателя.",
	},
}
