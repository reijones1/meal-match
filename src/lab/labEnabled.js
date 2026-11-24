// The design lab (switcher button, Shift+D, ?design=, phone preview) is a development tool.
// In the production build this is false: nobody gets the switcher, and the site always uses
// the default design.
export const LAB_ENABLED = import.meta.env.DEV
