/** What the closet check tries. Temperatures are "feels like", in Celsius. */
export const CHECK_WEATHER = [
  { id: 'hot', label: 'Hot', low: 26, high: 32, rain: 0 },
  { id: 'mild', label: 'Mild', low: 16, high: 21, rain: 0 },
  { id: 'rainy', label: 'Rainy', low: 11, high: 15, rain: 0.7 },
  { id: 'cold', label: 'Cold', low: 3, high: 8, rain: 0 },
  { id: 'freezing', label: 'Freezing', low: -8, high: -3, rain: 0 },
] as const
export const CHECK_OCCASIONS = ['sightseeing', 'work', 'nice-dinner', 'party', 'gym', 'hike', 'us-wedding', 'sangeet', 'temple'] as const
/** Plain, widely useful pieces to test one at a time. */
export const CHECK_IDEAS = ['black rain jacket', 'black umbrella', 'black winter coat', 'black thermal top', 'grey light sweater', 'white dress shirt', 'charcoal dress trousers', 'navy blazer', 'black dress shoes', 'brown loafers', 'brown boots', 'grey trail shoes', 'black running shoes', 'grey sports top', 'khaki shorts', 'maroon festive kurta', 'cream churidar'] as const
