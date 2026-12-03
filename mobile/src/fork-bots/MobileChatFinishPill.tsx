import { useState } from 'react'
import { ActivityIndicator, Pressable, Text } from 'react-native'
import { Check } from 'lucide-react-native'
import { useMobileTranslation } from '../i18n/use-mobile-translation'
import { useMobileColors } from '../theme/use-mobile-color-scheme'
import { themedStyleSheet, useThemedStyles } from '../theme/themed-styles'
import type { RpcClient } from '../transport/rpc/rpc-client-contract'
import { runMobileFinishChat } from './mobile-fork-chat-actions'

export function MobileChatFinishPill({
  client,
  sessionId,
  disabled = false,
  onToast
}: {
  client: RpcClient | null
  sessionId: string
  disabled?: boolean
  onToast?: (message: string, durationMs?: number) => void
}): React.JSX.Element | null {
  const colors = useMobileColors()
  const styles = useThemedStyles(stylesSheet)
  const t = useMobileTranslation()
  const [finishing, setFinishing] = useState(false)

  if (!client) {
    return null
  }

  const label = finishing
    ? t('fork.finishChat.finishing', 'Finishing…')
    : t('fork.finishChat.action', 'Finish')

  const handlePress = (): void => {
    if (disabled || finishing) {
      return
    }
    setFinishing(true)
    void runMobileFinishChat(client, sessionId)
      .then((result) => {
        if (result.outcome === 'archived') {
          onToast?.(t('fork.finishChat.archived', 'Chat finished and archived'))
        } else {
          onToast?.(
            t('fork.finishChat.stillOpen', 'Still open ({{count}})', {
              count: result.items.length
            })
          )
        }
      })
      .catch((error: unknown) => {
        const message =
          error instanceof Error ? error.message : t('fork.finishChat.failed', 'Finish failed')
        onToast?.(message)
      })
      .finally(() => setFinishing(false))
  }

  return (
    <Pressable
      disabled={disabled || finishing}
      onPress={(event) => {
        event.stopPropagation()
        handlePress()
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pill, (pressed || finishing) && styles.pillActive]}
    >
      {finishing ? (
        <ActivityIndicator size={10} color={colors.textPrimary} />
      ) : (
        <Check size={10} color={colors.textMuted} />
      )}
      <Text style={[styles.text, finishing && styles.textActive]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  )
}

const stylesSheet = themedStyleSheet((colors) => ({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    height: 19,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.bgRaised,
    opacity: 0.48,
    flexShrink: 0
  },
  pillActive: {
    opacity: 1,
    borderColor: colors.inputBorder
  },
  text: {
    fontSize: 10,
    fontWeight: '500',
    color: colors.textMuted
  },
  textActive: {
    color: colors.textPrimary
  }
}))
