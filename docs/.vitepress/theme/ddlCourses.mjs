const codeOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })

export function compareCourseCodes(a, b) {
  if (!a || !b) return Number(Boolean(b)) - Number(Boolean(a))
  return codeOrder.compare(a, b) || a.localeCompare(b, 'en')
}

// Keep legacy deadlines that only have a course name or a course code.
export function ddlCourses(rows) {
  const codes = new Map()
  const namesOnly = new Set()
  for (const row of rows) {
    const code = row.courseCode?.trim().toUpperCase()
    const name = row.course?.trim()
    if (code) {
      if (!codes.get(code)) codes.set(code, name || '')
    } else if (name) namesOnly.add(name)
  }
  const counts = new Map()
  for (const name of codes.values()) {
    namesOnly.delete(name)
    counts.set(name, (counts.get(name) || 0) + 1)
  }
  const options = [...codes].map(([code, name]) => ({
    key: code, code, name,
    label: name && counts.get(name) > 1 ? name + ' · ' + code : name || code
  }))
  for (const name of namesOnly) options.push({ key: 'name:' + name, code: '', name, label: name })
  return options.sort((a, b) => compareCourseCodes(a.code, b.code) || a.label.localeCompare(b.label, 'zh-CN'))
}

export function matchesCourse(item, option) {
  if (!option) return true
  if (option.code && item.courseCode) return option.code === item.courseCode.trim().toUpperCase()
  return Boolean(option.name && option.name === item.course?.trim())
}
