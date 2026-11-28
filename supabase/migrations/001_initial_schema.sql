-- SIMONIKA DITSAR — PostgreSQL + Row Level Security (RLS) Migration for Supabase
-- Direktorat Sarana Perkeretaapian, Direktorat Jenderal Perkeretaapian, Kemenhub RI

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. user_roles
CREATE TABLE IF NOT EXISTS user_roles (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. subdit
CREATE TABLE IF NOT EXISTS subdit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  is_tu BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_uid UUID UNIQUE,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  nip TEXT NOT NULL DEFAULT '',
  jabatan TEXT NOT NULL DEFAULT '',
  role_code TEXT NOT NULL REFERENCES user_roles(code),
  subdit_id UUID REFERENCES subdit(id),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. performance_years
CREATE TABLE IF NOT EXISTS performance_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  year INTEGER NOT NULL UNIQUE,
  label TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT false,
  is_locked BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. sasaran
CREATE TABLE IF NOT EXISTS sasaran (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  performance_year_id UUID NOT NULL REFERENCES performance_years(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(performance_year_id, code)
);

-- 6. indicator_frequencies
CREATE TABLE IF NOT EXISTS indicator_frequencies (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 7. indicators
CREATE TABLE IF NOT EXISTS indicators (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sasaran_id UUID NOT NULL REFERENCES sasaran(id),
  subdit_id UUID NOT NULL REFERENCES subdit(id),
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  unit TEXT NOT NULL,
  calculation_type TEXT NOT NULL,
  direction TEXT NOT NULL DEFAULT 'MAKIN_TINGGI_MAKIN_BAIK',
  formula_description TEXT NOT NULL,
  annual_method TEXT NOT NULL DEFAULT 'RATA_RATA_BULANAN',
  frequency_code TEXT NOT NULL REFERENCES indicator_frequencies(code),
  data_source TEXT NOT NULL DEFAULT '',
  combined_group_code TEXT,
  annual_target NUMERIC(14,2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(sasaran_id, code)
);

-- 8. periods
CREATE TABLE IF NOT EXISTS periods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  performance_year_id UUID NOT NULL REFERENCES performance_years(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  status TEXT NOT NULL DEFAULT 'TERBUKA',
  doc_deadline_date DATE NOT NULL,
  verify_deadline_date DATE NOT NULL,
  reopen_reason TEXT,
  reopened_by UUID REFERENCES users(id),
  reopened_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(year, month)
);

-- 9. monthly_targets
CREATE TABLE IF NOT EXISTS monthly_targets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  indicator_id UUID NOT NULL REFERENCES indicators(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  target_value NUMERIC(14,2) NOT NULL DEFAULT 0,
  distribution_pattern TEXT NOT NULL DEFAULT 'RATA',
  status TEXT NOT NULL DEFAULT 'DRAF',
  revision_reason TEXT,
  submitted_by UUID REFERENCES users(id),
  submitted_at TIMESTAMPTZ,
  approved_by UUID REFERENCES users(id),
  approved_at TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(indicator_id, year, month)
);

-- 10. realizations
CREATE TABLE IF NOT EXISTS realizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  indicator_id UUID NOT NULL REFERENCES indicators(id),
  period_id UUID NOT NULL REFERENCES periods(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL CHECK (month BETWEEN 1 AND 12),
  numerator NUMERIC(14,2),
  denominator NUMERIC(14,2),
  realization_value NUMERIC(14,2),
  capaian_percent NUMERIC(8,2),
  status_capaian TEXT NOT NULL DEFAULT 'KOSONG',
  workflow_status TEXT NOT NULL DEFAULT 'DRAF',
  evaluation TEXT NOT NULL DEFAULT '',
  constraints TEXT NOT NULL DEFAULT '',
  additional_notes TEXT NOT NULL DEFAULT '',
  verification_notes TEXT NOT NULL DEFAULT '',
  submitted_by UUID REFERENCES users(id),
  submitted_at TIMESTAMPTZ,
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(indicator_id, year, month),
  CONSTRAINT chk_no_self_verify CHECK (verified_by IS NULL OR verified_by <> submitted_by)
);

-- 11. supporting_document_templates
CREATE TABLE IF NOT EXISTS supporting_document_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subdit_id UUID NOT NULL REFERENCES subdit(id),
  indicator_id UUID REFERENCES indicators(id),
  name TEXT NOT NULL,
  allowed_formats TEXT NOT NULL DEFAULT 'PDF,XLSX',
  requires_signature BOOLEAN NOT NULL DEFAULT true,
  deadline_day INTEGER NOT NULL DEFAULT 5,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. required_documents
CREATE TABLE IF NOT EXISTS required_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id UUID NOT NULL REFERENCES supporting_document_templates(id),
  subdit_id UUID NOT NULL REFERENCES subdit(id),
  indicator_id UUID REFERENCES indicators(id),
  period_id UUID NOT NULL REFERENCES periods(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  document_name TEXT NOT NULL,
  due_date DATE NOT NULL,
  requires_signature BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'BELUM_ADA',
  is_permanently_late BOOLEAN NOT NULL DEFAULT false,
  signature_verified BOOLEAN NOT NULL DEFAULT false,
  rejection_notes TEXT NOT NULL DEFAULT '',
  verified_by UUID REFERENCES users(id),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(template_id, period_id)
);

-- 13. submitted_documents
CREATE TABLE IF NOT EXISTS submitted_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  required_document_id UUID NOT NULL REFERENCES required_documents(id),
  version INTEGER NOT NULL DEFAULT 1,
  original_filename TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  file_size BIGINT NOT NULL,
  file_format TEXT NOT NULL,
  uploaded_by UUID NOT NULL REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_current BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 14. realization_evidences
CREATE TABLE IF NOT EXISTS realization_evidences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  realization_id UUID NOT NULL REFERENCES realizations(id) ON DELETE CASCADE,
  required_document_id UUID NOT NULL REFERENCES required_documents(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(realization_id, required_document_id)
);

-- 15. follow_ups
CREATE TABLE IF NOT EXISTS follow_ups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  indicator_id UUID NOT NULL REFERENCES indicators(id),
  realization_id UUID REFERENCES realizations(id),
  year INTEGER NOT NULL,
  month INTEGER NOT NULL,
  cause_category TEXT NOT NULL,
  cause_description TEXT NOT NULL,
  specific_action TEXT NOT NULL,
  pic_name TEXT NOT NULL,
  due_date DATE NOT NULL,
  expected_impact TEXT NOT NULL,
  excess_explanation TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'BELUM_DIMULAI',
  before_capaian NUMERIC(8,2),
  after_capaian NUMERIC(8,2),
  created_by UUID NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 16. follow_up_reviews
CREATE TABLE IF NOT EXISTS follow_up_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  follow_up_id UUID NOT NULL REFERENCES follow_ups(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  is_effective BOOLEAN NOT NULL DEFAULT false,
  review_notes TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 17. milestones
CREATE TABLE IF NOT EXISTS milestones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  indicator_id UUID NOT NULL REFERENCES indicators(id),
  year INTEGER NOT NULL,
  quarter_or_stage TEXT NOT NULL,
  title TEXT NOT NULL,
  due_date DATE NOT NULL,
  submitted_date DATE,
  status TEXT NOT NULL DEFAULT 'BELUM_JATUH_TEMPO',
  evidence_note TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 18. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  subdit_id UUID REFERENCES subdit(id),
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  reminder_stage TEXT NOT NULL DEFAULT 'H1',
  target_route TEXT NOT NULL DEFAULT '/',
  period_label TEXT NOT NULL DEFAULT '',
  due_date TEXT NOT NULL DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT false,
  channel TEXT NOT NULL DEFAULT 'IN_APP',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 19. notification_logs
CREATE TABLE IF NOT EXISTS notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID REFERENCES notifications(id),
  recipient_user_id UUID NOT NULL REFERENCES users(id),
  channel TEXT NOT NULL,
  delivery_status TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  sent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 20. system_configurations
CREATE TABLE IF NOT EXISTS system_configurations (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  label TEXT NOT NULL,
  description TEXT NOT NULL,
  updated_by UUID REFERENCES users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 21. verification_history
CREATE TABLE IF NOT EXISTS verification_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type TEXT NOT NULL,
  entity_id UUID NOT NULL,
  action TEXT NOT NULL,
  actor_id UUID NOT NULL REFERENCES users(id),
  actor_role TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 22. audit_logs (Append-Only)
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID,
  user_name TEXT NOT NULL,
  user_role TEXT NOT NULL,
  activity_type TEXT NOT NULL,
  object_type TEXT NOT NULL,
  object_id TEXT NOT NULL,
  old_value JSONB,
  new_value JSONB,
  ip_address TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Prevent UPDATE/DELETE on audit_logs
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs bersifat append-only dan tidak dapat diubah atau dihapus';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_no_update ON audit_logs;
CREATE TRIGGER trg_audit_no_update BEFORE UPDATE ON audit_logs FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();
DROP TRIGGER IF EXISTS trg_audit_no_delete ON audit_logs;
CREATE TRIGGER trg_audit_no_delete BEFORE DELETE ON audit_logs FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- Row Level Security (RLS)
ALTER TABLE indicators ENABLE ROW LEVEL SECURITY;
ALTER TABLE monthly_targets ENABLE ROW LEVEL SECURITY;
ALTER TABLE realizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE required_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE submitted_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Helper function to fetch current user role & subdit
CREATE OR REPLACE FUNCTION current_app_user_role() RETURNS TEXT AS $$
  SELECT role_code FROM users WHERE auth_uid = auth.uid() AND is_active = true LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

CREATE OR REPLACE FUNCTION current_app_user_subdit() RETURNS UUID AS $$
  SELECT subdit_id FROM users WHERE auth_uid = auth.uid() AND is_active = true LIMIT 1;
$$ LANGUAGE sql SECURITY DEFINER STABLE;

-- Policies for indicators, realizations, required_documents (Cross-Subdit Isolation)
CREATE POLICY "indicators_read_policy" ON indicators FOR SELECT USING (
  current_app_user_role() IN ('VERIFIKATOR', 'PIMPINAN', 'ADMIN_SISTEM')
  OR (current_app_user_role() = 'PIC_SUBDIT' AND subdit_id = current_app_user_subdit())
);

CREATE POLICY "realizations_read_policy" ON realizations FOR SELECT USING (
  current_app_user_role() IN ('VERIFIKATOR', 'PIMPINAN', 'ADMIN_SISTEM')
  OR EXISTS (
    SELECT 1 FROM indicators i
    WHERE i.id = realizations.indicator_id AND i.subdit_id = current_app_user_subdit()
  )
);

CREATE POLICY "required_documents_read_policy" ON required_documents FOR SELECT USING (
  current_app_user_role() IN ('VERIFIKATOR', 'PIMPINAN', 'ADMIN_SISTEM')
  OR (current_app_user_role() = 'PIC_SUBDIT' AND subdit_id = current_app_user_subdit())
);

CREATE POLICY "notifications_owner_policy" ON notifications FOR ALL USING (
  user_id = (SELECT id FROM users WHERE auth_uid = auth.uid() LIMIT 1)
);

CREATE POLICY "audit_logs_read_policy" ON audit_logs FOR SELECT USING (
  current_app_user_role() IN ('VERIFIKATOR', 'ADMIN_SISTEM')
);
