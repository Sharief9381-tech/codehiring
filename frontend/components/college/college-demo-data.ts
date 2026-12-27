/**
 * Isolated, explicitly labelled synthetic demonstration dataset for
 * evaluating the College Workspace before real student records exist.
 * NEVER mixed with live institutional database queries.
 */

export const DEMO_COLLEGE_DASHBOARD = {
  college: {
    name: "Riverdale Institute of Technology (Demo)",
    code: "DEMO-RIT",
    location: "Bengaluru, Karnataka · Synthetic Evaluation Dataset",
  },
  filters: {
    department: "all",
    batch: "all",
    availableDepartments: ["CSE", "ECE", "IT", "MECH", "AI & ML"],
    availableBatches: ["2026", "2025"],
  },
  overview: {
    totalStudents: 240,
    activeStudents: 198,
    eligibleStudents: 215,
    incompleteProfiles: 28,
    lowActivityStudents: 34,
    registrationRate: 83,
    avgProfileCompletion: 81,
    avgProblems: 164,
    avgContributions: 212,
    avgRating: 1385,
    placementRate: 68,
    placementRateOfTotal: 61,
    avgPackageLpa: 9.4,
    highestPackageLpa: 26.0,
    packageSampleSize: 138,
    activeDrivesCount: 4,
    totalDrivesCount: 11,
  },
  placement: {
    total: 240,
    eligible: 215,
    placed: 146,
    interviewing: 31,
    searching: 63,
    placementRate: 68,
    placementRateOfTotal: 61,
  },
  pipeline: [
    { stage: "Registered", count: 240 },
    { stage: "Eligible", count: 215 },
    { stage: "Interviewing", count: 31 },
    { stage: "Placed", count: 146 },
  ],
  departments: [
    { name: "CSE", students: 84, eligible: 78, placed: 64, interviewing: 8, searching: 12, avgProblems: 228, avgRating: 1490, avgProfileCompletion: 89, placementRate: 82, placementRateOfTotal: 76 },
    { name: "AI & ML", students: 42, eligible: 39, placed: 31, interviewing: 5, searching: 6, avgProblems: 195, avgRating: 1420, avgProfileCompletion: 85, placementRate: 79, placementRateOfTotal: 74 },
    { name: "IT", students: 48, eligible: 44, placed: 30, interviewing: 7, searching: 11, avgProblems: 162, avgRating: 1350, avgProfileCompletion: 82, placementRate: 68, placementRateOfTotal: 63 },
    { name: "ECE", students: 38, eligible: 32, placed: 15, interviewing: 7, searching: 16, avgProblems: 98, avgRating: 1210, avgProfileCompletion: 74, placementRate: 47, placementRateOfTotal: 39 },
    { name: "MECH", students: 28, eligible: 22, placed: 6, interviewing: 4, searching: 18, avgProblems: 54, avgRating: null, avgProfileCompletion: 68, placementRate: 27, placementRateOfTotal: 21 },
  ],
  batches: [
    { batch: "2026", students: 128, eligible: 114, placed: 62, interviewing: 26, searching: 40, avgProblems: 172, placementRate: 54 },
    { batch: "2025", students: 112, eligible: 101, placed: 84, interviewing: 5, searching: 23, avgProblems: 155, placementRate: 83 },
  ],
  companyHiring: [
    { company: "Northstar Systems (Demo)", hired: 42 },
    { company: "Apex FinTech (Demo)", hired: 28 },
    { company: "Bluepeak Cloud (Demo)", hired: 22 },
    { company: "Helios Analytics (Demo)", hired: 18 },
    { company: "Crescent Robotics (Demo)", hired: 12 },
  ],
  needsSupport: [
    { id: "demo-1", name: "Aarav Verma (Demo)", rollNumber: "22ME014", branch: "MECH", graduationYear: 2026, totalProblems: 18, platforms: 1, profileCompletionPct: 43, reasons: ["May benefit from guided practice (<50 solved)", "Missing: Resume, LinkedIn"], placementStatus: "searching" },
    { id: "demo-2", name: "Priya Nair (Demo)", rollNumber: "22EC029", branch: "ECE", graduationYear: 2026, totalProblems: 0, platforms: 0, profileCompletionPct: 57, reasons: ["No coding profile linked", "Missing: Resume"], placementStatus: "searching" },
    { id: "demo-3", name: "Rohan Das (Demo)", rollNumber: "22IT041", branch: "IT", graduationYear: 2026, totalProblems: 34, platforms: 1, profileCompletionPct: 57, reasons: ["May benefit from guided practice (<50 solved)", "Missing: Skills"], placementStatus: "searching" },
  ],
  activeDrives: [
    { _id: "dd-1", title: "Software Development Engineer", companyName: "Northstar Systems (Demo)", type: "Full-time", location: "Bengaluru", deadline: new Date(Date.now() + 86400000 * 9).toISOString(), applications: 92, status: "active" },
    { _id: "dd-2", title: "Data Analyst Intern", companyName: "Helios Analytics (Demo)", type: "Internship + PPO", location: "Hyderabad", deadline: new Date(Date.now() + 86400000 * 14).toISOString(), applications: 64, status: "shortlisted" },
    { _id: "dd-3", title: "Cloud Support Associate", companyName: "Bluepeak Cloud (Demo)", type: "Full-time", location: "On Campus", deadline: new Date(Date.now() + 86400000 * 5).toISOString(), applications: 78, status: "interviews" },
  ],
  announcements: [
    { _id: "da-1", title: "Pre-Placement Talk: Northstar Systems (Demo)", message: "Attendance is mandatory for eligible CSE, IT, and AI & ML candidates at Auditorium A, 10:00 AM.", type: "drive", pinned: true, createdAt: new Date(Date.now() - 86400000).toISOString() },
    { _id: "da-2", title: "Resume Review Clinic (Demo)", message: "Faculty mentors are hosting department-wise resume reviews this Friday between 2 PM and 5 PM.", type: "training", pinned: false, createdAt: new Date(Date.now() - 86400000 * 3).toISOString() },
  ],
  lastUpdated: new Date().toISOString(),
}
