// Hardcoded starter list. Each cuisine just needs an id, name, emoji, and a short blurb.
//
// `tags` intentionally only ever contains "spicy" here, and only for cuisines where that's
// a well-established general trait. Cuisines aren't inherently vegan/vegetarian/gluten-free
// the way a specific dish is (Ethiopian food has great vegan dishes, but also meat-heavy
// ones) — that filtering only applies in "Specific dishes" mode, see src/lib/deck.js.
//
// `taglines` are specific, sensory dish callouts (not the cuisine name again) shown over a
// real food photo when one's available — one is picked at random per deck build so repeat
// sessions don't always read the same line. `description` stays as the plain-text fallback
// for when there's no photo (or no location) to build the photo treatment from at all.
export const cuisines = [
  {
    id: 1,
    name: 'Italian',
    emoji: '🍝',
    description: 'Pasta, pizza, and rich tomato sauces.',
    tags: [],
    taglines: [
      'Charred wood-fired crust, molten mozzarella, torn basil.',
      'Silky carbonara, crisp guanciale, cracked black pepper.',
      'Slow-simmered ragù clinging to fresh pappardelle.',
    ],
  },
  {
    id: 2,
    name: 'Mexican',
    emoji: '🌮',
    description: 'Tacos, salsas, and bold spices.',
    tags: ['spicy'],
    taglines: [
      'Charred al pastor, caramelized pineapple, cilantro and lime.',
      'Crispy carnitas, tangy salsa verde, warm corn tortillas.',
      'Molten queso fundido with blistered peppers.',
    ],
  },
  {
    id: 3,
    name: 'Japanese',
    emoji: '🍣',
    description: 'Sushi, ramen, and delicate flavors.',
    tags: [],
    taglines: [
      'Torched salmon nigiri, glossy and rich.',
      'Steaming tonkotsu broth, melty chashu pork.',
      'Crispy tempura shatter with delicate dipping sauce.',
    ],
  },
  {
    id: 4,
    name: 'Indian',
    emoji: '🍛',
    description: 'Curries, spices, and fresh naan.',
    tags: ['spicy'],
    taglines: [
      'Smoky tandoori char, cooling raita, fresh naan.',
      'Buttery paneer tikka masala, simmered low and slow.',
      'Crispy samosas, tangy tamarind chutney.',
    ],
  },
  {
    id: 5,
    name: 'Thai',
    emoji: '🍜',
    description: 'Sweet, sour, salty, and spicy in balance.',
    tags: ['spicy'],
    taglines: [
      'Charred pad kra pao, fresh basil, fried egg on top.',
      'Creamy green curry, fragrant lemongrass, fresh chilies.',
      'Smoky pad thai with charred wok-seared shrimp.',
    ],
  },
  {
    id: 6,
    name: 'Chinese',
    emoji: '🥡',
    description: 'Stir-fries, dumplings, and noodles.',
    tags: [],
    taglines: [
      'Crispy-skin duck, glossy hoisin glaze.',
      'Sizzling wok-charred noodles, deep umami soy.',
      'Steamed soup dumplings, rich broth inside.',
    ],
  },
  {
    id: 7,
    name: 'French',
    emoji: '🥐',
    description: 'Buttery pastries and classic sauces.',
    tags: [],
    taglines: [
      'Buttery, flaky croissant layers, still warm.',
      'Crisp-topped crème brûlée, cracked with a spoon.',
      'Rich coq au vin, slow-braised in red wine.',
    ],
  },
  {
    id: 8,
    name: 'Greek',
    emoji: '🥙',
    description: 'Olive oil, feta, and fresh herbs.',
    tags: [],
    taglines: [
      'Charred souvlaki, crisp edges, juicy center.',
      'Tangy tzatziki, warm pillowy pita.',
      'Crispy phyllo baklava, dripping with honey.',
    ],
  },
  {
    id: 9,
    name: 'Korean',
    emoji: '🍢',
    description: 'Kimchi, barbecue, and bold ferments.',
    tags: ['spicy'],
    taglines: [
      'Sizzling bulgogi, caramelized edges, charred sesame.',
      'Crispy Korean fried chicken, glossy gochujang glaze.',
      'Bubbling kimchi jjigae, tangy and fiery.',
    ],
  },
  {
    id: 10,
    name: 'Vietnamese',
    emoji: '🍲',
    description: 'Fresh herbs, broths, and pho.',
    tags: [],
    taglines: [
      'Steaming pho broth, fresh herbs, tender brisket.',
      'Crispy bánh mì crust, tangy pickled veggies.',
      'Charred lemongrass pork over broken rice.',
    ],
  },
  {
    id: 11,
    name: 'Spanish',
    emoji: '🥘',
    description: 'Tapas, paella, and smoky paprika.',
    tags: [],
    taglines: [
      'Crispy-bottomed paella, smoky saffron rice.',
      'Sizzling garlic shrimp, glistening olive oil.',
      'Crunchy patatas bravas, smoky paprika aioli.',
    ],
  },
  {
    id: 12,
    name: 'Lebanese',
    emoji: '🧆',
    description: 'Hummus, falafel, and grilled meats.',
    tags: [],
    taglines: [
      'Charred kofta skewers, fresh mint yogurt.',
      'Crispy falafel, crackling crust, fluffy center.',
      'Silky hummus, warm pita, olive oil pooling.',
    ],
  },
  {
    id: 13,
    name: 'American',
    emoji: '🍔',
    description: 'Burgers, barbecue, and comfort food.',
    tags: [],
    taglines: [
      'Charred smash burger, melty cheese, crisp edges.',
      'Fall-apart smoked brisket, sticky glaze.',
      'Crispy fried chicken, honey drizzle.',
    ],
  },
  {
    id: 14,
    name: 'Ethiopian',
    emoji: '🌶️',
    description: 'Injera and richly spiced stews.',
    tags: ['spicy'],
    taglines: [
      'Tangy injera soaking up rich berbere stew.',
      'Slow-simmered doro wat, deep spiced heat.',
      'Charred tibs, fresh rosemary, sizzling platter.',
    ],
  },
  {
    id: 15,
    name: 'Brazilian',
    emoji: '🍖',
    description: 'Grilled meats and hearty sides.',
    tags: [],
    taglines: [
      'Charred picanha, crackling salt crust.',
      'Crispy pão de queijo, warm and cheesy inside.',
      'Smoky churrasco skewers straight off the fire.',
    ],
  },
]
