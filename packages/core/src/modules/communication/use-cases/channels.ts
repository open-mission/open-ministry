import type { ChannelMessage } from "../ports";
import type { DeliveryChannel } from "../schemas";
import type { CommunicationDeps } from "./types";

type ChannelSender = { send(message: ChannelMessage): Promise<void> };

/** In-app delivery is persisted as a notification, never handed to an external port. */
export function channelSender(deps: CommunicationDeps, channel: DeliveryChannel): ChannelSender | null {
  switch (channel) {
    case "email":
      return deps.mailer;
    case "whatsapp":
      return deps.whatsapp;
    case "push":
      return deps.push;
    case "in_app":
      return null;
    default:
      return null;
  }
}

export async function sendChannel(
  deps: CommunicationDeps,
  channel: DeliveryChannel,
  message: ChannelMessage,
): Promise<void> {
  const sender = channelSender(deps, channel);
  if (sender) await sender.send(message);
}

export const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
