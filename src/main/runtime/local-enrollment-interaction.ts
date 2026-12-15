let enrolling = false
let desktopActions = 0

export async function withLocalEnrollmentInteraction<T>(run: () => Promise<T>): Promise<T> {
  if (enrolling || desktopActions > 0) {
    throw new Error('The trusted desktop is busy.')
  }
  enrolling = true
  try {
    return await run()
  } finally {
    enrolling = false
  }
}

export async function withDesktopAutomation<T>(run: () => Promise<T>): Promise<T> {
  if (enrolling) {
    throw new Error('Desktop automation is paused while a local enrollment is open.')
  }
  desktopActions++
  try {
    return await run()
  } finally {
    desktopActions--
  }
}
