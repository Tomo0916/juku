/** 国旗（country-flag-icons / MIT）。小さい SVG なので1つのまとまりにして、使う画面でだけ読みこむ */
const FLAGS = import.meta.glob('../../node_modules/country-flag-icons/3x2/*.svg', { query: '?url', import: 'default', eager: true }) as Record<string, string>
export const flagUrl = (a2: string) => FLAGS[`../../node_modules/country-flag-icons/3x2/${a2}.svg`]
