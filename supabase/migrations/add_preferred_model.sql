-- Per-user preferred PRIMARY Groq model for the agent.
-- The fallback chain still applies; groqWithFallback reorders from this model.
-- NULL = use the default primary (first entry in GROQ_MODELS).
ALTER TABLE framer_study_settings
  ADD COLUMN IF NOT EXISTS preferred_model text;
