export const majors = ['理论与应用力学', '能源', '机器人']

// Course codes remain strings so leading zeroes survive imports.
const [mechanics, , robotics] = majors
const initialMajors = new Map([
  ['00330220', [robotics]],  // 自动控制原理
  ['00331540', [mechanics]], // 弹性力学
  ['00331900', majors],      // 概率与数理统计
  ['00332242', [mechanics]], // 数学物理方法（下）
  ['00332281', [mechanics]], // 流体力学（上）
  ['00332300', [robotics]],  // 工程流体力学
  ['00334280', [robotics]],  // 仿生机器人
  ['00334390', [robotics]],  // 机器学习基础
  ['00334450', [mechanics]], // 数理统计
  ['00334590', [robotics]]   // 先进制造与机器人实践
])

export function courseMajors(course) {
  return course.majors ?? initialMajors.get(course.courseCode) ?? []
}

export function majorLabel(course) {
  const values = courseMajors(course)
  return values.length === majors.length ? '三专业共修' : values.join(' / ')
}
