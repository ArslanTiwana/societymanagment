ALTER TABLE service_cases DROP CONSTRAINT IF EXISTS service_cases_module_check;
ALTER TABLE service_cases ADD CONSTRAINT service_cases_module_check CHECK(module IN ('09','10','11','12','15','16','17','18'));
ALTER TABLE service_settings DROP CONSTRAINT IF EXISTS service_settings_module_check;
ALTER TABLE service_settings ADD CONSTRAINT service_settings_module_check CHECK(module IN ('09','10','11','13','14','19'));
