// Hand-written campus reports with known duplicate groups, used to evaluate the algorithms.

// Each incident is one real-world problem; its reports are different people describing it.
// A report is [title, description, urgent?]. Single-report incidents are the "new ticket" cases.
export const INCIDENTS = [
  { id: 'wifi-library', category: 'network', department: 'IT', reports: [
    ['Wifi not working in library', 'The wifi in the central library has been down since morning, cannot connect at all.'],
    ['No internet at the library', 'Library internet is not working. My laptop shows connected but no pages load.'],
    ['Library wireless network down', 'Wireless connection in the main library keeps failing, nobody on the second floor can get online.'],
    ['Cannot connect to wifi, library 2nd floor', 'Network is down in the library second floor reading hall since 9am.'],
  ] },
  { id: 'wifi-hostel-b', category: 'network', department: 'IT', reports: [
    ['Wifi very slow in hostel block B', 'Internet in block B hostel is extremely slow every evening, videos keep buffering.'],
    ['Slow internet block B', 'The wifi speed in hostel block B is very slow at night, pages take minutes to load.'],
    ['Hostel B network slow', 'Block B wifi barely works after 7pm, speed is terrible for all rooms.'],
  ] },
  { id: 'lms-login', category: 'network', department: 'IT', reports: [
    ['Cannot log in to the student portal', 'The student portal gives an invalid password error even after I reset my password.'],
    ['Portal login failing', 'I am unable to sign in to the student portal, it says wrong credentials every time.'],
    ['Student portal password reset not working', 'Reset my portal password twice but login still rejected with an error message.'],
    ['Unable to access student portal', 'Login to the portal fails for me and my classmates since yesterday.'],
    ['Portal sign in error', 'Student portal login shows an error and will not let me in.'],
  ] },
  { id: 'lab-pc', category: 'network', department: 'IT', reports: [
    ['Computers in lab 3 not starting', 'Most of the desktop computers in computer lab 3 do not boot up, screens stay black.'],
    ['Lab 3 PCs broken', 'Computer lab 3 machines will not turn on, we could not do our practical today.'],
    ['Desktop computers dead in lab three', 'The desktops in lab three are not starting at all, black screen on every machine.'],
  ] },
  { id: 'printer-admin', category: 'network', department: 'IT', reports: [
    ['Printer jammed in admin block', 'The printer near the admin office is jammed and shows a paper error.'],
    ['Admin office printer not printing', 'Printing is not working at the admin block, paper stuck inside the printer.'],
    ['Paper stuck in printer admin building', 'Printer at the administration building has a paper jam and cannot print documents.'],
  ] },
  { id: 'projector-201', category: 'building', department: 'Facilities', reports: [
    ['Projector not working in room 201', 'The projector in classroom 201 does not turn on, lecture was cancelled.'],
    ['Room 201 projector broken', 'No display from the projector in room 201, the lamp seems dead.'],
    ['Classroom 201 projector issue', 'Projector in room 201 will not power on, we could not see the slides.'],
  ] },
  { id: 'projector-305', category: 'building', department: 'Facilities', reports: [
    ['Projector flickering in room 305', 'The projector in room 305 flickers constantly and the picture keeps disappearing.'],
    ['Room 305 projector display flickers', 'Display from the projector in classroom 305 flickers and turns off randomly.'],
    ['Flickering projector classroom 305', 'Projector picture in 305 keeps flickering during lectures.'],
  ] },
  { id: 'ac-seminar', category: 'building', department: 'Facilities', reports: [
    ['Air conditioner not cooling in seminar hall', 'The air conditioning in the seminar hall is not cooling, the hall is very hot.'],
    ['Seminar hall AC broken', 'AC is not working in the seminar hall, impossible to sit through the event.'],
    ['Seminar hall too hot, AC off', 'The air conditioner in the seminar hall has stopped cooling.'],
    ['AC problem in seminar hall', 'Seminar hall air conditioning not working since Monday.'],
  ] },
  { id: 'water-leak-corridor', category: 'building', department: 'Facilities', reports: [
    ['Water leaking from ceiling in science block corridor', 'Water is leaking from the ceiling in the science block corridor and the floor is wet and slippery.', true],
    ['Ceiling leak science block', 'A leak from the ceiling is dripping water on the corridor floor of the science block, slippery floor is dangerous.', true],
    ['Corridor flooded near chemistry lab', 'Water is leaking in the science block corridor near the chemistry lab, the floor is flooded.', true],
  ] },
  { id: 'lift-main', category: 'building', department: 'Facilities', reports: [
    ['Lift stuck in main building', 'The lift in the main building is stuck between floors and not moving.', true],
    ['Elevator not working main block', 'Main building elevator stopped working and someone is stuck inside, please help urgently.', true],
    ['Main building lift broken', 'The lift is broken and does not respond to the buttons.'],
  ] },
  { id: 'lights-parking', category: 'building', department: 'Facilities', reports: [
    ['Street lights off in parking area', 'The lights in the student parking area are not working, it is completely dark at night.'],
    ['Parking lot dark at night', 'No lights in the parking lot since last week, feels unsafe.'],
    ['Broken lights near the parking', 'Lighting near the vehicle parking is out, very dark after evening classes.'],
  ] },
  { id: 'hostel-water', category: 'hostel', department: 'Hostel', reports: [
    ['No water supply in hostel block A', 'There has been no running water in hostel block A since last night.'],
    ['Block A hostel water shortage', 'Water supply to hostel block A has stopped, bathrooms have no water.'],
    ['Water not coming in block A taps', 'No water in the taps of block A hostel since yesterday evening.'],
    ['Hostel A without water', 'Block A hostel has no water supply, we cannot shower or wash.'],
  ] },
  { id: 'hostel-hotwater', category: 'hostel', department: 'Hostel', reports: [
    ['Geyser not working in hostel block C', 'The hot water geyser in hostel block C bathroom does not heat, only cold water comes.'],
    ['No hot water block C', 'Hot water is not available in block C hostel, geyser seems broken.'],
    ['Block C geyser broken', 'Geyser in the block C bathrooms has stopped heating water.'],
  ] },
  { id: 'mess-food', category: 'hostel', department: 'Hostel', reports: [
    ['Bad food quality in hostel mess', 'The mess food is stale and tasteless, many students fell sick after dinner.', true],
    ['Mess food poisoning', 'Several students got stomach pain after eating in the hostel mess last night, food was stale.', true],
    ['Stale food served at mess', 'Food in the hostel mess was stale yesterday and smelled bad.'],
  ] },
  { id: 'hostel-noise', category: 'hostel', department: 'Hostel', reports: [
    ['Loud music in hostel late at night', 'Students play very loud music after midnight on the third floor, impossible to sleep.'],
    ['Noise disturbance third floor hostel', 'Constant loud noise after midnight from the third floor rooms of the hostel.'],
    ['Night noise in hostel', 'Loud music late at night every day in the hostel, we cannot sleep or study.'],
  ] },
  { id: 'library-books', category: 'academic', department: 'Library', reports: [
    ['Required textbook missing from library', 'The recommended database systems textbook is not available in the library, all copies are missing.'],
    ['Database textbook not in library', 'Cannot find any copy of the database systems book in the library shelves.'],
    ['Library has no copies of database systems book', 'The library does not have the database systems textbook for our course, please buy more copies.'],
  ] },
  { id: 'library-hours', category: 'academic', department: 'Library', reports: [
    ['Extend library hours during exams', 'Please keep the library open until midnight during the examination period.'],
    ['Library closing too early before exams', 'The library closes at 6pm, we need longer opening hours during exam weeks.'],
    ['Longer library timing for exam season', 'Request to open the library later in the evening while exams are going on.'],
  ] },
  { id: 'exam-schedule', category: 'academic', department: 'Examination', reports: [
    ['Two exams scheduled at the same time', 'The final exam timetable has data structures and networks on the same date and time, please fix the clash.'],
    ['Exam timetable clash', 'My data structures and computer networks exams are at the same time on the final timetable.'],
    ['Clash in final exam schedule', 'Two of my final exams overlap on the same day and time, the timetable needs correcting.'],
    ['Overlapping exam dates', 'Data structures exam and networks exam are scheduled together, please reschedule.'],
  ] },
  { id: 'result-delay', category: 'academic', department: 'Examination', reports: [
    ['Semester results not published', 'The results for last semester are still not published on the portal after two months.'],
    ['Result publication delayed', 'We are still waiting for the semester results, they have not been announced.'],
    ['Last semester marks not available', 'Marks for the last semester exams have not been uploaded yet.'],
  ] },
  { id: 'admit-card', category: 'academic', department: 'Examination', reports: [
    ['Admit card not downloadable', 'I cannot download my admit card from the portal, it shows a blank page.', true],
    ['Admit card download error', 'The admit card page gives an error and the exam is tomorrow, please help urgently.', true],
    ['Cannot get exam admit card', 'Admit card is not available for download, my exam starts tomorrow.', true],
  ] },
  // Single-report incidents: the algorithm should open a new ticket for each.
  { id: 's01', category: 'network', department: 'IT', reports: [['Email account locked', 'My university email account is locked after too many login attempts.']] },
  { id: 's02', category: 'network', department: 'IT', reports: [['Software license request for MATLAB', 'Please install the MATLAB license on the research lab computers.']] },
  { id: 's03', category: 'network', department: 'IT', reports: [['Webcam missing in lab 5', 'The computers in lab five have no webcams for the online viva.']] },
  { id: 's04', category: 'network', department: 'IT', reports: [['VPN access for thesis students', 'Need VPN access to read journal papers from home.']] },
  { id: 's05', category: 'building', department: 'Facilities', reports: [['Broken chair in room 104', 'Several chairs in classroom 104 have broken legs.']] },
  { id: 's06', category: 'building', department: 'Facilities', reports: [['Whiteboard markers missing', 'There are no markers for the whiteboard in room 310.']] },
  { id: 's07', category: 'building', department: 'Facilities', reports: [['Sports ground waterlogged', 'The football ground is waterlogged after rain and unusable.']] },
  { id: 's08', category: 'building', department: 'Facilities', reports: [['Door lock broken, physics store', 'The lock on the physics store room door is broken and will not close.']] },
  { id: 's09', category: 'building', department: 'Facilities', reports: [['Fire extinguisher expired', 'The fire extinguisher on the second floor of the admin block has expired.', true]] },
  { id: 's10', category: 'building', department: 'Facilities', reports: [['Gym equipment broken', 'The treadmill and two weight machines in the campus gym are broken.']] },
  { id: 's11', category: 'hostel', department: 'Hostel', reports: [['Cockroaches in hostel kitchen', 'There are lots of cockroaches in the shared kitchen of the girls hostel.']] },
  { id: 's12', category: 'hostel', department: 'Hostel', reports: [['Laundry machine out of order', 'The washing machine in the boys hostel laundry room is out of order.']] },
  { id: 's13', category: 'hostel', department: 'Hostel', reports: [['Room allotment mistake', 'I was allotted a room that is already occupied, please correct the allotment.']] },
  { id: 's14', category: 'hostel', department: 'Hostel', reports: [['Visitor policy question', 'Can my parents stay overnight in the guest room when they visit?']] },
  { id: 's15', category: 'hostel', department: 'Hostel', reports: [['Electric socket sparking in room 12', 'The wall socket in hostel room 12 is sparking when I plug in a charger, I smell burning.', true]] },
  { id: 's16', category: 'academic', department: 'Library', reports: [['Overdue fine charged wrongly', 'I returned my book on time but the library shows a fine on my account.']] },
  { id: 's17', category: 'academic', department: 'Library', reports: [['Request journal subscription', 'Please subscribe to the IEEE journals for the electronics department.']] },
  { id: 's18', category: 'academic', department: 'Library', reports: [['Silent zone not silent', 'People talk loudly in the library silent reading zone.']] },
  { id: 's19', category: 'academic', department: 'Examination', reports: [['Revaluation request form', 'Where can I submit the revaluation form for my physics paper?']] },
  { id: 's20', category: 'academic', department: 'Examination', reports: [['Name spelled wrong on marksheet', 'My name is spelled incorrectly on the provisional marksheet.']] },
  { id: 's21', category: 'academic', department: 'Examination', reports: [['Exam hall seating plan missing', 'The seating plan for the entrance exam was not posted at the hall.']] },
  { id: 's22', category: 'academic', department: 'Examination', reports: [['Backlog exam application', 'How do I apply for the backlog examination this semester?']] },
  // Non-urgent reports that use alarming words in an everyday sense; they test false alarms.
  { id: 'n01', category: 'building', department: 'Facilities', reports: [['Fire safety poster is torn', 'The fire safety poster in the main corridor is torn and needs replacing.']] },
  { id: 'n02', category: 'building', department: 'Facilities', reports: [['Fire drill schedule question', 'When is the next fire drill for the science block this semester?']] },
  { id: 'n03', category: 'academic', department: 'Library', reports: [['Urgent request for library book', 'Please reserve the algorithms textbook for me, I need it next week for my project.']] },
  { id: 'n04', category: 'building', department: 'Facilities', reports: [['Gasket worn on lab tap', 'The rubber gasket on the chemistry lab tap is worn and needs a replacement.']] },
  { id: 'n05', category: 'network', department: 'IT', reports: [['Firewall blocks research site', 'The campus firewall blocks a journal website I need for my research.']] },
  { id: 'n06', category: 'academic', department: 'Examination', reports: [['Sick leave form link broken', 'The link to download the sick leave form on the portal does not open.']] },
  { id: 'n07', category: 'hostel', department: 'Hostel', reports: [['Electricity bill query', 'Why is the electricity bill in the hostel higher than last month?']] },
  { id: 'n08', category: 'academic', department: 'Library', reports: [['Seminar room booking for today', 'Can the library seminar room be booked for today afternoon for a study group?']] },
];

// Flattens the incidents into reports in a fixed pseudo-random arrival order.
export function buildReports(seed = 7) {
  const reports = [];

  for (const incident of INCIDENTS) {
    incident.reports.forEach(([title, description, urgent = false], index) => {
      reports.push({
        key: `${incident.id}#${index + 1}`,
        incidentId: incident.id,
        category: incident.category,
        department: incident.department,
        title,
        description,
        urgent,
      });
    });
  }

  // Seeded shuffle so duplicates arrive interleaved with other reports.
  let state = seed;
  const random = () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
  for (let i = reports.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [reports[i], reports[j]] = [reports[j], reports[i]];
  }

  return reports;
}
