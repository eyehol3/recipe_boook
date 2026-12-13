/**
 * Test helpers — mock factories for ctx, session, services.
 */

/**
 * Create a mock Telegram context.
 */
export function mockCtx(overrides = {}) {
  const session = { pendingNote: null, ...overrides.session }
  const sentMessages = []
  const editedMessages = []
  const answeredQueries = []
  const actions = []

  const ctx = {
    chat: { id: 123 },
    message: { text: '', ...overrides.message },
    callbackQuery: { message: { text: '' }, ...overrides.callbackQuery },
    session,
    match: overrides.match || [],
    reply: async (text, opts) => {
      const msg = { message_id: sentMessages.length + 1000, text, ...opts }
      sentMessages.push(msg)
      return msg
    },
    answerCbQuery: async (text) => {
      answeredQueries.push(text)
    },
    editMessageText: async (text, opts) => {
      editedMessages.push({ text, ...opts })
    },
    editMessageReplyMarkup: async (markup) => {
      editedMessages.push({ markup })
    },
    sendChatAction: async (action) => {
      actions.push(action)
    },
    telegram: {
      editMessageText: async (chatId, msgId, inlineMsgId, text, opts) => {
        editedMessages.push({ chatId, msgId, text, ...opts })
      },
      getFileLink: async () => ({ href: 'https://example.com/voice.ogg' }),
    },
    // expose for assertions
    _sentMessages: sentMessages,
    _editedMessages: editedMessages,
    _answeredQueries: answeredQueries,
    _actions: actions,
  }

  return ctx
}
