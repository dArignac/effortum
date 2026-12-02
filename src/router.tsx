import { Loader } from "@mantine/core";
import { createRouter } from "@tanstack/react-router";
import { getGlobalStartContext } from "@tanstack/react-start";
import { routeTree } from "./routeTree.gen";

function getServerNonce(): string | undefined {
  try {
    const context = getGlobalStartContext() as { nonce?: string } | undefined;
    return context?.nonce;
  } catch {
    return undefined;
  }
}

// Create a new router instance
export const getRouter = () => {
  const nonce = getServerNonce();

  const router = createRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    ...(nonce ? { ssr: { nonce } } : {}),
    defaultPendingComponent: () => (
      <Loader color="blue" size="lg" type="bars" />
    ),
  });

  return router;
};
