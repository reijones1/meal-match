// "Sam", "Sam and Priya", "Sam, Priya and Jordan".
export const listNames = (names) =>
  names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
