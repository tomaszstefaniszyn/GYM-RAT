export async function onRequestError(
  error: unknown,
  request: Readonly<{ path: string; method: string }>,
  context: Readonly<{ routePath: string; routeType: string; routerKind: string }>,
) {
  // Request paths can contain client access tokens; never write the raw URL or error body. 
  console.error('[gym-rat] błąd', context.routerKind, context.routeType, context.routePath, request.method, error instanceof Error ? error.name : 'UnknownError')
}
