// The order of the setup's steps. Back goes one step back until the
// install has started; from then on there is no way back.
export type Step = 'welcome' | 'language' | 'licence' | 'options' | 'progress' | 'finish'

export const STEPS: readonly Step[] = ['welcome', 'language', 'licence', 'options', 'progress', 'finish']

export function nextStep(s: Step): Step {
  return STEPS[Math.min(STEPS.indexOf(s) + 1, STEPS.length - 1)]
}

/** The step Back leads to; none on the first step and once the install has started. */
export function prevStep(s: Step): Step | null {
  const i = STEPS.indexOf(s)
  if (i <= 0 || i >= STEPS.indexOf('progress')) return null
  return STEPS[i - 1]
}
