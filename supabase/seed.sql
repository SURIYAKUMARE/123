-- ==============================================================================
-- MaterialHub - Optional Starter Categories Seed
-- Run after 001_initial_schema.sql. Contains NO fake material statistics.
-- ==============================================================================

INSERT INTO public.categories (name, slug, description, color)
VALUES
  ('Computer Science', 'computer-science', 'Algorithms, networking, systems, and programming guides', '#4f46e5'),
  ('Engineering', 'engineering', 'Technical schematics, lab manuals, and CAD references', '#2563eb'),
  ('Mathematics', 'mathematics', 'Calculus, linear algebra, probability, and proof sheets', '#7c3aed'),
  ('Design & Visuals', 'design-visuals', 'UI kits, diagrams, typography, and reference imagery', '#0284c7'),
  ('Documentation', 'documentation', 'Handbooks, SOPs, policy manuals, and study notes', '#6366f1')
ON CONFLICT (slug) DO NOTHING;
