import { createNavigation } from './navigation'
import { useStore } from './store'

export const { path, navigate, setGuard } = createNavigation(window)

/** Para o wouter usar a navegação que sabe esperar por texto não salvo. */
export const useAppLocation = (): [string, typeof navigate] => [useStore(path), navigate]
