-- Agent memory: stores what agent has learned about each student
-- NOTE: FK references to profiles(id) removed — profiles table doesn't exist in this project.
CREATE TABLE IF NOT EXISTS agent_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  weak_topics TEXT[],
  strong_topics TEXT[],
  study_preferences JSONB DEFAULT '{}',
  past_confusions JSONB DEFAULT '[]',
  total_sessions INT DEFAULT 0,
  last_active TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id)
);

-- User progress tracking (topic completion per user)
CREATE TABLE IF NOT EXISTS user_progress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  topic TEXT NOT NULL,
  subject TEXT,
  status TEXT DEFAULT 'pending',
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id, topic)
);

-- Agent conversations: full chat history per student
CREATE TABLE IF NOT EXISTS agent_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  role TEXT NOT NULL,
  content TEXT NOT NULL,
  tool_name TEXT,
  tool_result JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Push notification subscriptions
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  subscription JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(user_id)
);

-- Scheduled notifications queue
CREATE TABLE IF NOT EXISTS notification_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  scheduled_for TIMESTAMP NOT NULL,
  sent BOOLEAN DEFAULT FALSE,
  sent_at TIMESTAMP,
  notification_type TEXT,
  created_at TIMESTAMP DEFAULT NOW()
);

-- RLS
ALTER TABLE agent_memory ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE notification_queue ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can only access their own agent data" ON agent_memory;
DROP POLICY IF EXISTS "Users can manage their own progress" ON user_progress;
DROP POLICY IF EXISTS "Users can only access their own conversations" ON agent_conversations;
DROP POLICY IF EXISTS "Users manage their own push subscriptions" ON push_subscriptions;
DROP POLICY IF EXISTS "Users see their own notifications" ON notification_queue;

CREATE POLICY "Users can only access their own agent data" ON agent_memory FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can manage their own progress" ON user_progress FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can only access their own conversations" ON agent_conversations FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users manage their own push subscriptions" ON push_subscriptions FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users see their own notifications" ON notification_queue FOR SELECT USING (auth.uid() = user_id);
