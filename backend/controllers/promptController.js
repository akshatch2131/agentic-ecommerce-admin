const { z } = require('zod');
const PendingAction = require('../models/PendingAction');
const { selectToolFromPrompt } = require('../utils/llm');
const { executePromptTool, confirmPendingAction } = require('../utils/promptTools');

const promptBodySchema = z.object({
  message: z.string().trim().min(1, 'Prompt message cannot be empty').max(1000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string(),
      })
    )
    .optional()
    .default([]),
});

async function handlePrompt(req, res) {
  const parsed = promptBodySchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid prompt body' });
  }

  const { message, history } = parsed.data;
  const decision = await selectToolFromPrompt(message, history);

  if (!decision.tool && decision.textReply) {
    return res.json({
      status: 'ok',
      provider: decision.provider,
      message: decision.textReply,
    });
  }

  const outcome = await executePromptTool({
    tool: decision.tool,
    rawArgs: decision.args,
    user: req.user,
    req,
  });

  res.json({
    ...outcome,
    provider: decision.provider,
  });
}

async function handleConfirm(req, res) {
  const result = await confirmPendingAction({
    pendingId: req.params.id,
    user: req.user,
    req,
  });
  res.status(result.status).json(result.body);
}

async function handleCancel(req, res) {
  await PendingAction.deleteOne({ _id: req.params.id, userId: req.user._id });
  res.json({ status: 'cancelled', message: 'Action cancelled.' });
}

module.exports = { handlePrompt, handleConfirm, handleCancel };
