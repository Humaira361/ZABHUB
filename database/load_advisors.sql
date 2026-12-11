
INSERT INTO valid_zab_ids (zab_id, full_name, email, role, program, campus) VALUES
  ('F001', 'Muhammad Adeel Karim', 'adeel.karim@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F002', 'Adil Ahmed Unar', 'adil.ahmed@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F003', 'Dr. Adeel Ansari', 'adeel.ansari@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F004', 'Sheikh Usama Khalid', 'usama.khalid@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F005', 'Mubeen Ahmed Khan', 'mubeen.khan@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F006', 'Faria Jameel', 'faria.jameel@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F007', 'Muhammad Ahsan', 'm.ahsan@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F008', 'Khawaja Mohiuddin', 'khawaja.mohiuddin@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F009', 'Dr. Muhammad Umar Siddiqui', 'dr.umar.siddiqui@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F010', 'Dr. Husnain Mansoor Ali', 'husnain.mansoor@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F011', 'Ayesha Ghayas', 'ayesha.ghayas@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F012', 'Abid Ali', 'abid.ali@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F013', 'Naveed Ghani', 'naveed.ghani@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F014', 'Sadia Aziz', 'sadia.aziz@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F015', 'Syed Muhammad Hassan', 'syed.hassan@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F016', 'Ali Mobin Memon', 'ali.mobin@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F017', 'Waqar Ahmed Malik', 'waqar.ahmed@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F018', 'Faryal Zia', 'faryal.zia@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F019', 'Dr. Farhan Mumtaz', 'farhan.mumtaz@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F020', 'Dr. Muhammad Atif', 'm.atif@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F021', 'Aiman Daud', 'aiman.daud@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F022', 'Syed Muhammad Naeem', 's.m.naeem@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F023', 'Kaneez Tahera Batool', 'kaneez.batool@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F024', 'Dr. Muhammad Danish Khan', 'mdanish.khan@szabist.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F025', 'Syed Muhammad Sami Ul Huda', 's.m.sami@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F026', 'Dr. Faraz Junejo', 'faraz.junejo@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F027', 'Dr. Shahzad Haroon', 'shahzad.haroon@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F028', 'Asim Riaz', 'asim.riaz@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F029', 'Faraz Afsar', 'syed.faraz@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi'),
  ('F030', 'Asif Khalid Qureshi', 'asif.khalid@szabist.edu.pk', 'supervisor', 'BSCS', 'Karachi')
ON CONFLICT DO NOTHING;

INSERT INTO users (zab_id, email, full_name, campus, program, batch, password_hash, role)
SELECT v.zab_id, v.email, v.full_name, v.campus, v.program, v.batch, '$2b$12$hfkdq08x//ozOD5FS8rLmeUxZLajTFqhsoa/pF3/mRnZ3aFvm2cC6', v.role
  FROM valid_zab_ids v
 WHERE v.role = 'supervisor' AND v.zab_id ~ '^F[0-9]{3}$' AND NOT v.is_registered
   AND NOT EXISTS (SELECT 1 FROM users u WHERE lower(u.email) = lower(v.email));
