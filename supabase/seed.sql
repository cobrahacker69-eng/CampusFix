-- supabase/seed.sql
-- Idempotent DEVELOPMENT seed data for CampusFix.
-- Clearly labeled fictional campus ("Northbridge Polytechnic University - Demo Campus").
-- NEVER seeds predictable privileged user passwords into production.

DO $$
DECLARE
  v_campus_id UUID := '11111111-1111-4111-8111-111111111101';
  v_bld_eng UUID := '22222222-2222-4222-8222-222222222201';
  v_bld_lib UUID := '22222222-2222-4222-8222-222222222202';
  v_bld_sci UUID := '22222222-2222-4222-8222-222222222203';
  v_bld_hostel UUID := '22222222-2222-4222-8222-222222222204';
  v_bld_admin UUID := '22222222-2222-4222-8222-222222222205';
  v_bld_util UUID := '22222222-2222-4222-8222-222222222206';

  v_loc_eng_204 UUID := '33333333-3333-4333-8333-333333333301';
  v_loc_eng_lab UUID := '33333333-3333-4333-8333-333333333302';
  v_loc_lib_read UUID := '33333333-3333-4333-8333-333333333303';
  v_loc_sci_chem UUID := '33333333-3333-4333-8333-333333333304';
  v_loc_hostel_308 UUID := '33333333-3333-4333-8333-333333333305';
  v_loc_hostel_wing UUID := '33333333-3333-4333-8333-333333333306';
  v_loc_admin_lobby UUID := '33333333-3333-4333-8333-333333333307';
  v_loc_util_pump UUID := '33333333-3333-4333-8333-333333333308';

  v_cat_elec UUID := '44444444-4444-4444-8444-444444444401';
  v_cat_plumb UUID := '44444444-4444-4444-8444-444444444402';
  v_cat_water UUID := '44444444-4444-4444-8444-444444444403';
  v_cat_net UUID := '44444444-4444-4444-8444-444444444404';
  v_cat_class UUID := '44444444-4444-4444-8444-444444444405';
  v_cat_lab UUID := '44444444-4444-4444-8444-444444444406';
  v_cat_furn UUID := '44444444-4444-4444-8444-444444444407';
  v_cat_san UUID := '44444444-4444-4444-8444-444444444408';
  v_cat_hostel UUID := '44444444-4444-4444-8444-444444444409';
  v_cat_access UUID := '44444444-4444-4444-8444-444444444410';
  v_cat_infra UUID := '44444444-4444-4444-8444-444444444411';
BEGIN
  -- 1. Demo Campus
  INSERT INTO public.campuses (id, name, slug, timezone, emergency_phone)
  VALUES (
    v_campus_id,
    'Northbridge Polytechnic University (Demo Campus)',
    'northbridge-polytechnic',
    'UTC',
    'Campus Security Desk: +1-555-0199 (Ext. 911)'
  )
  ON CONFLICT (id) DO NOTHING;

  -- 2. Maintenance Rules
  INSERT INTO public.maintenance_rules (campus_id)
  VALUES (v_campus_id)
  ON CONFLICT (campus_id) DO NOTHING;

  -- 3. Departments
  INSERT INTO public.departments (campus_id, code, name, kind)
  VALUES
    (v_campus_id, 'ELEC-OPS', 'Electrical & Power Systems', 'MAINTENANCE'),
    (v_campus_id, 'PLUMB-CIV', 'Plumbing & Civil Works', 'MAINTENANCE'),
    (v_campus_id, 'IT-NET', 'Campus IT & AV Networks', 'IT'),
    (v_campus_id, 'HOSTEL-OPS', 'Residential & Hostel Facilities', 'HOSTEL'),
    (v_campus_id, 'CSE', 'Computer Science & Engineering', 'ACADEMIC'),
    (v_campus_id, 'CHEM', 'Applied Chemistry', 'ACADEMIC')
  ON CONFLICT (campus_id, code) DO NOTHING;

  -- 4. Buildings with schematic coordinates
  INSERT INTO public.buildings (id, campus_id, code, name, building_type, floor_count, map_x, map_y)
  VALUES
    (v_bld_eng, v_campus_id, 'ENG-A', 'Turing Engineering Block', 'ACADEMIC', 4, 24.00, 32.00),
    (v_bld_lib, v_campus_id, 'LIB-C', 'Central Knowledge Library', 'COMMON', 3, 50.00, 28.00),
    (v_bld_sci, v_campus_id, 'SCI-B', 'Faraday Science & Labs', 'LABORATORY', 4, 74.00, 34.00),
    (v_bld_hostel, v_campus_id, 'RES-N', 'Northbridge Residence Hall', 'HOSTEL', 5, 28.00, 74.00),
    (v_bld_admin, v_campus_id, 'ADM-1', 'Founders Administration Wing', 'ADMIN', 2, 54.00, 68.00),
    (v_bld_util, v_campus_id, 'UTL-P', 'Central Utility & Pump Plant', 'UTILITY', 1, 78.00, 75.00)
  ON CONFLICT (id) DO NOTHING;

  -- 5. Locations (with deterministic QR tokens for demo testing)
  INSERT INTO public.locations (id, campus_id, building_id, floor_label, room_code, name, location_type, is_private_residential, criticality, qr_token)
  VALUES
    (v_loc_eng_204, v_campus_id, v_bld_eng, '2nd Floor', 'ENG-204', 'Lecture Hall 204', 'CLASSROOM', FALSE, 'HIGH', '90000000-0000-4000-8000-000000000001'),
    (v_loc_eng_lab, v_campus_id, v_bld_eng, '3rd Floor', 'ENG-309', 'Systems Computing Lab', 'LAB', FALSE, 'HIGH', '90000000-0000-4000-8000-000000000002'),
    (v_loc_lib_read, v_campus_id, v_bld_lib, '2nd Floor', 'LIB-201', 'Quiet Reading Atrium', 'STUDY_HALL', FALSE, 'MEDIUM', '90000000-0000-4000-8000-000000000003'),
    (v_loc_sci_chem, v_campus_id, v_bld_sci, '1st Floor', 'SCI-105', 'Analytical Chemistry Lab', 'LAB', FALSE, 'CRITICAL', '90000000-0000-4000-8000-000000000004'),
    (v_loc_hostel_308, v_campus_id, v_bld_hostel, '3rd Floor', 'RES-308', 'Residence Room 308', 'HOSTEL_ROOM', TRUE, 'MEDIUM', '90000000-0000-4000-8000-000000000005'),
    (v_loc_hostel_wing, v_campus_id, v_bld_hostel, '2nd Floor', 'RES-2C', 'Floor 2 Common Washroom & Corridor', 'CORRIDOR', FALSE, 'HIGH', '90000000-0000-4000-8000-000000000006'),
    (v_loc_admin_lobby, v_campus_id, v_bld_admin, 'Ground Floor', 'ADM-G01', 'Main Accessible Ramp & Lobby', 'ACCESS_ENTRY', FALSE, 'HIGH', '90000000-0000-4000-8000-000000000007'),
    (v_loc_util_pump, v_campus_id, v_bld_util, 'Ground Floor', 'UTL-01', 'Main Water Booster Manifold', 'UTILITY_ROOM', FALSE, 'CRITICAL', '90000000-0000-4000-8000-000000000008')
  ON CONFLICT (id) DO NOTHING;

  -- 6. Issue Categories (All required campus domains)
  INSERT INTO public.issue_categories (id, campus_id, slug, name, subcategory, default_sla_hours, base_safety_risk, is_safety_sensitive, safety_guidance)
  VALUES
    (v_cat_elec, v_campus_id, 'electrical', 'Electrical', 'Power & Lighting', 12, 5, TRUE, 'Stay clear of exposed wiring, sparks, or burning odors. Shut off local breaker only if trained and safe.'),
    (v_cat_plumb, v_campus_id, 'plumbing', 'Plumbing', 'Leaks & Drainage', 24, 3, FALSE, 'Avoid standing water near electrical outlets and report active flooding immediately.'),
    (v_cat_water, v_campus_id, 'water-supply', 'Water Supply', 'Drinking & Pressurized Supply', 16, 3, FALSE, NULL),
    (v_cat_net, v_campus_id, 'internet', 'Internet & Wi-Fi', 'Access Points & Campus LAN', 24, 1, FALSE, NULL),
    (v_cat_class, v_campus_id, 'classroom-equipment', 'Classroom Equipment', 'Projectors, Audio & Smartboards', 24, 1, FALSE, NULL),
    (v_cat_lab, v_campus_id, 'laboratory-equipment', 'Laboratory Equipment', 'Benches, Fume Hoods & Instruments', 12, 4, TRUE, 'Do not operate damaged lab equipment or compromised fume hoods. Alert the lab supervisor immediately.'),
    (v_cat_furn, v_campus_id, 'furniture', 'Furniture', 'Desks, Seating & Fixtures', 72, 1, FALSE, NULL),
    (v_cat_san, v_campus_id, 'sanitation', 'Sanitation', 'Restrooms & Waste Hygiene', 12, 2, FALSE, NULL),
    (v_cat_hostel, v_campus_id, 'hostel-maintenance', 'Hostel Maintenance', 'Residential Utilities & Locks', 24, 2, FALSE, NULL),
    (v_cat_access, v_campus_id, 'accessibility', 'Accessibility', 'Elevators, Ramps & Tactile Paths', 8, 4, TRUE, 'If a passenger is trapped in an elevator, contact Campus Security immediately before submitting a ticket.'),
    (v_cat_infra, v_campus_id, 'general-infrastructure', 'General Infrastructure', 'Doors, Windows, HVAC & Roof', 48, 2, FALSE, NULL)
  ON CONFLICT (id) DO NOTHING;

  -- 7. Assets
  INSERT INTO public.assets (campus_id, location_id, category_id, asset_tag, name, model_info, criticality, qr_token)
  VALUES
    (v_campus_id, v_loc_eng_204, v_cat_class, 'AST-PRJ-204', 'Laser Classroom Projector 204', 'Epson EB-L630U', 'HIGH', '91000000-0000-4000-8000-000000000001'),
    (v_campus_id, v_loc_eng_lab, v_cat_net, 'AST-SWT-309', 'Core Rack Switch ENG-309', 'Cisco Catalyst 9300', 'CRITICAL', '91000000-0000-4000-8000-000000000002'),
    (v_campus_id, v_loc_sci_chem, v_cat_lab, 'AST-FUME-105', 'Chemical Fume Hood #2', 'Labconco Protector', 'CRITICAL', '91000000-0000-4000-8000-000000000003'),
    (v_campus_id, v_loc_lib_read, v_cat_infra, 'AST-HVAC-201', 'Atrium HVAC Air Handler', 'Trane M-Series', 'HIGH', '91000000-0000-4000-8000-000000000004'),
    (v_campus_id, v_loc_admin_lobby, v_cat_access, 'AST-ELV-ADM1', 'Administration Accessibility Lift', 'Otis Gen2', 'CRITICAL', '91000000-0000-4000-8000-000000000005'),
    (v_campus_id, v_loc_util_pump, v_cat_water, 'AST-PUMP-01', 'Primary Potable Water Booster Pump', 'Grundfos CR-32', 'CRITICAL', '91000000-0000-4000-8000-000000000006')
  ON CONFLICT (campus_id, asset_tag) DO NOTHING;
END $$;
