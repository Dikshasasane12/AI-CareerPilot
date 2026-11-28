export const initialApplications = [
  {
    id: "app-1",
    company: "Northstar Labs",
    role: "Frontend Engineer",
    date: "2026-11-18",
    status: "Interview",
    notes: "Technical interview with the product team.",
  },
  {
    id: "app-2",
    company: "Meridian Health",
    role: "Junior Product Analyst",
    date: "2026-11-14",
    status: "Shortlisted",
    notes: "Follow up next week.",
  },
  {
    id: "app-3",
    company: "Fieldwork Studio",
    role: "React Developer",
    date: "2026-11-10",
    status: "Applied",
    notes: "",
  },
  {
    id: "app-4",
    company: "Orbit Finance",
    role: "Software Engineer I",
    date: "2026-11-04",
    status: "Offered",
    notes: "Offer received.",
  },
  {
    id: "app-5",
    company: "Brightpath",
    role: "Web Developer",
    date: "2026-10-28",
    status: "Rejected",
    notes: "",
  },
];

export const weeklyActivity = [
  { day: "Mon", analysis: 2, practice: 1, applications: 1 },
  { day: "Tue", analysis: 1, practice: 2, applications: 0 },
  { day: "Wed", analysis: 3, practice: 1, applications: 1 },
  { day: "Thu", analysis: 1, practice: 3, applications: 0 },
  { day: "Fri", analysis: 2, practice: 2, applications: 2 },
  { day: "Sat", analysis: 1, practice: 1, applications: 0 },
  { day: "Sun", analysis: 0, practice: 1, applications: 0 },
];

export const upcomingInterviews = [
  {
    id: "interview-1",
    date: "2026-11-25",
    time: "10:30 AM",
    company: "Northstar Labs",
    role: "Frontend Engineer",
  },
  {
    id: "interview-2",
    date: "2026-11-28",
    time: "2:00 PM",
    company: "Meridian Health",
    role: "Junior Product Analyst",
  },
];

export const skillProgress = [
  { name: "React", current: 78, target: 90, category: "Frontend" },
  { name: "JavaScript", current: 72, target: 85, category: "Frontend" },
  { name: "SQL", current: 46, target: 70, category: "Data" },
  { name: "System design", current: 32, target: 60, category: "Engineering" },
  { name: "Communication", current: 84, target: 90, category: "Professional" },
];

export const interviewQuestions = [
  {
    question: "Tell me about a project where you improved the user experience.",
    hint: "Describe the user need, your role, and how you measured the result.",
  },
  {
    question: "How do you approach debugging an issue you cannot reproduce?",
    hint: "Walk through how you gather evidence, narrow variables, and communicate.",
  },
  {
    question: "What trade-offs did you consider in a recent technical decision?",
    hint: "Explain the constraints, options, and why your choice made sense.",
  },
];
