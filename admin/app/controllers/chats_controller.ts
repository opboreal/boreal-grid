// Modified by Op BOREAL (ADR 0006): strings moved to language files
import { inject } from '@adonisjs/core'
import type { HttpContext } from '@adonisjs/core/http'
import { ChatService } from '#services/chat_service'
import { createSessionSchema, updateSessionSchema, addMessageSchema } from '#validators/chat'
import KVStore from '#models/kv_store'
import { SystemService } from '#services/system_service'
import { SERVICE_NAMES } from '../../constants/service_names.js'
import logger from '@adonisjs/core/services/logger'
import { tr } from '../boreal/i18n.js'

@inject()
export default class ChatsController {
  constructor(private chatService: ChatService, private systemService: SystemService) {}

  async inertia(ctx: HttpContext) {
    const { inertia, response } = ctx
    const aiAssistantInstalled = await this.systemService.checkServiceInstalled(SERVICE_NAMES.OLLAMA)
    if (!aiAssistantInstalled) {
      return response.status(404).json({ error: await tr(ctx, 'server:chats.assistantNotInstalled') })
    }
    
    const chatSuggestionsEnabled = await KVStore.getValue('chat.suggestionsEnabled')
    return inertia.render('chat', {
      settings: {
        chatSuggestionsEnabled: chatSuggestionsEnabled ?? false,
      },
    })
  }

  async index({}: HttpContext) {
    return await this.chatService.getAllSessions()
  }

  async show(ctx: HttpContext) {
    const { params, response } = ctx
    const sessionId = parseInt(params.id)
    const session = await this.chatService.getSession(sessionId)

    if (!session) {
      return response.status(404).json({ error: await tr(ctx, 'server:chats.sessionNotFound') })
    }

    return session
  }

  async store(ctx: HttpContext) {
    const { request, response } = ctx
    try {
      const data = await request.validateUsing(createSessionSchema)
      const session = await this.chatService.createSession(data.title, data.model)
      return response.status(201).json(session)
    } catch (error) {
      logger.error({ err: error }, '[ChatsController] Failed to create session')
      return response.status(500).json({
        error: await tr(ctx, 'server:chats.createFailed'),
      })
    }
  }

  async suggestions(ctx: HttpContext) {
    const { response } = ctx
    try {
      const suggestions = await this.chatService.getChatSuggestions()
      return response.status(200).json({ suggestions })
    } catch (error) {
      logger.error({ err: error }, '[ChatsController] Failed to get suggestions')
      return response.status(500).json({
        error: await tr(ctx, 'server:chats.suggestionsFailed'),
      })
    }
  }

  async update(ctx: HttpContext) {
    const { params, request, response } = ctx
    try {
      const sessionId = parseInt(params.id)
      const data = await request.validateUsing(updateSessionSchema)
      const session = await this.chatService.updateSession(sessionId, data)
      return session
    } catch (error) {
      logger.error({ err: error }, '[ChatsController] Failed to update session')
      return response.status(500).json({
        error: await tr(ctx, 'server:chats.updateFailed'),
      })
    }
  }

  async destroy(ctx: HttpContext) {
    const { params, response } = ctx
    try {
      const sessionId = parseInt(params.id)
      await this.chatService.deleteSession(sessionId)
      return response.status(204)
    } catch (error) {
      logger.error({ err: error }, '[ChatsController] Failed to delete session')
      return response.status(500).json({
        error: await tr(ctx, 'server:chats.deleteFailed'),
      })
    }
  }

  async addMessage(ctx: HttpContext) {
    const { params, request, response } = ctx
    try {
      const sessionId = parseInt(params.id)
      const data = await request.validateUsing(addMessageSchema)
      const message = await this.chatService.addMessage(sessionId, data.role, data.content)
      return response.status(201).json(message)
    } catch (error) {
      logger.error({ err: error }, '[ChatsController] Failed to add message')
      return response.status(500).json({
        error: await tr(ctx, 'server:chats.addMessageFailed'),
      })
    }
  }

  async destroyAll(ctx: HttpContext) {
    const { response } = ctx
    try {
      const result = await this.chatService.deleteAllSessions()
      return response.status(200).json(result)
    } catch (error) {
      logger.error({ err: error }, '[ChatsController] Failed to delete all sessions')
      return response.status(500).json({
        error: await tr(ctx, 'server:chats.deleteAllFailed'),
      })
    }
  }
}
