/**
 * Exam (protected): a DOM for one test file, happy-dom on the globals, React told it runs under
 * `act`. Returns the teardown.
 */
import { GlobalRegistrator } from '@happy-dom/global-registrator'

export function registerDom(): () => Promise<void> {
  GlobalRegistrator.register({ url: 'https://example.test/' })
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
  return async () => {
    await GlobalRegistrator.unregister()
  }
}
