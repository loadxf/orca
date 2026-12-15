import type { ConnectorActErrorCode } from '../../../../shared/connector-action-contract'
import {
  hostNotSignedIn,
  serverSignInSteps,
  type OrcaSignInServer
} from '../../../../shared/bots/host-orca-sign-in'

export const NO_CONNECTOR_EFFECT = { effectsApplied: false } as const

type ConnectorFailure = { status: number | null; error: string | null; sessionRefused?: true }

export function connectorFailureMayHaveActed(failure: ConnectorFailure): boolean {
  return (
    failure.error === 'post_uncertain' ||
    (!failure.sessionRefused &&
      (failure.status === null ||
        failure.status < 400 ||
        failure.status === 408 ||
        failure.status === 429 ||
        failure.status >= 500))
  )
}

/** A refusal whose code the CLI reads and whose message a bot can act on. */
export class ConnectorActError extends Error {
  constructor(
    readonly code: ConnectorActErrorCode,
    message: string,
    readonly data?: typeof NO_CONNECTOR_EFFECT
  ) {
    super(message)
  }
}

/** The host signed out of Orca, for the bot to relay: a headless server names itself and how it signs in. */
export function signedOutError(host: {
  server: OrcaSignInServer
  botName: string
}): ConnectorActError {
  const steps = serverSignInSteps(host.server, host.botName, 'bot')
  return new ConnectorActError(
    'connector_not_connected',
    steps
      ? `${hostNotSignedIn(host.server)}, so it can't reach Orca Cloud. ${steps} Then try again.`
      : `${hostNotSignedIn(host.server)}: sign in to Orca Cloud on this computer, then try again.`,
    NO_CONNECTOR_EFFECT
  )
}

/** A cloud failure in words; only an answer that never came is "didn't answer". */
export function actFailure(
  verb: string,
  ref: string | undefined,
  failure: ConnectorFailure,
  host: { server: OrcaSignInServer; botName: string }
): ConnectorActError {
  // Signed out, or a sign-in the connector-token route still refused after the session refresh.
  if (
    failure.error !== 'post_uncertain' &&
    (failure.sessionRefused || (failure.status === 401 && failure.error === 'signed_out'))
  ) {
    return signedOutError(host)
  }
  if (connectorFailureMayHaveActed(failure)) {
    if (verb === 'set') {
      return new ConnectorActError(
        'connector_set_unknown',
        `Orca Cloud didn't answer, so the change may have been made. Read ${ref ?? 'the issue'} before trying again.`
      )
    }
    // A reply's files may have been queued too: a retry under new ids would post them twice.
    if (verb === 'post' || verb === 'attach' || verb === 'reply') {
      return new ConnectorActError(
        'connector_post_unknown',
        `Orca Cloud didn't answer, so the ${verb === 'attach' ? 'file' : verb} may have gone. Read ${ref ?? (verb === 'reply' ? 'the thread that woke you' : 'the place')} before trying again.`
      )
    }
    if (verb === 'canvas' || verb === 'list') {
      return new ConnectorActError(
        'connector_post_unknown',
        `Orca Cloud didn't answer, so the ${verb} may have been created. Check ${ref ?? 'the channel'} before trying again.`
      )
    }
    return new ConnectorActError(
      'connector_unavailable',
      verb === 'edit' || verb === 'delete'
        ? `Orca Cloud didn't answer, so the ${verb} may have gone through. Read ${ref ?? 'the message'} before trying again.`
        : "Orca Cloud didn't answer; nothing was done. Try again in a moment."
    )
  }
  if (failure.status === 404 && failure.error === 'unknown_bot') {
    return new ConnectorActError(
      'bot_not_in_cloud',
      "This bot isn't on Orca Cloud from this machine yet: connect it to Slack, Linear or GitHub, or wait a moment after connecting it.",
      NO_CONNECTOR_EFFECT
    )
  }
  const reason = failure.error ?? `HTTP ${failure.status}`
  return failure.status === 400
    ? new ConnectorActError(
        'connector_invalid_request',
        `Orca Cloud refused the request (${reason}).`,
        NO_CONNECTOR_EFFECT
      )
    : new ConnectorActError(
        'connector_refused',
        `Orca Cloud refused it (${reason}).`,
        NO_CONNECTOR_EFFECT
      )
}
