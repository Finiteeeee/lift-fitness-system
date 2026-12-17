export declare function createPageNavigation(runtime: typeof uni): {
  run(
    method: 'navigateTo' | 'redirectTo' | 'navigateBack',
    options: {
      url?: string
      delta?: number
      fail?: (error: unknown) => void
    }
  ): boolean
  reset(): void
}
