/**
 * Export tabular data to an Excel-compatible UTF-8 BOM CSV file.
 * @param {string} filename
 * @param {Array<{ label: string, key?: string, get?: (row: any, index: number) => any }>} columns
 * @param {Array<any>} rows
 */
export function downloadCsv(filename, columns, rows) {
  const escapeCell = (value) => {
    if (value === null || value === undefined) return ''
    const str = String(value).replace(/\r?\n/g, ' ')
    if (/[",]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }

  const header = columns.map((col) => escapeCell(col.label)).join(',')
  const body = (rows || []).map((row, index) =>
    columns
      .map((col) => {
        const val = typeof col.get === 'function' ? col.get(row, index) : row?.[col.key]
        return escapeCell(val)
      })
      .join(',')
  )

  const csvContent = '\uFEFF' + [header, ...body].join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
