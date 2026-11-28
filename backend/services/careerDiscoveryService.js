const { generateJson } = require("./aiService");
const { buildJsonPrompt } = require("../utils/prompts");

const CAREERS = [
  { slug:"frontend-developer",title:"Frontend Developer",description:"Build accessible, responsive user interfaces for web applications.",requiredSkills:["HTML","CSS","JavaScript","React","Git"],optionalSkills:["TypeScript","Testing","Accessibility","Design Systems"],technologies:["React","Vite","Redux","Tailwind CSS","Playwright"],projects:["Responsive portfolio","E-commerce UI","Component library"],prerequisites:["Basic web development","Programming fundamentals"],responsibilities:["Build reusable UI","Integrate APIs","Optimize frontend performance"],related:["Full Stack Developer","UI/UX Designer","MERN Stack Developer"] },
  { slug:"backend-developer",title:"Backend Developer",description:"Design APIs, business logic, databases, and server-side services.",requiredSkills:["JavaScript","Node.js","Express","MongoDB","REST APIs","Git"],optionalSkills:["Docker","Redis","Testing","System Design"],technologies:["Node.js","Express","MongoDB","Postman","Docker"],projects:["REST API","Authentication service","Task management backend"],prerequisites:["Programming fundamentals","Databases","HTTP"],responsibilities:["Build APIs","Model data","Secure services"],related:["Full Stack Developer","DevOps Engineer","MERN Stack Developer"] },
  { slug:"full-stack-developer",title:"Full Stack Developer",description:"Develop complete web applications across frontend and backend layers.",requiredSkills:["HTML","CSS","JavaScript","React","Node.js","MongoDB","Git"],optionalSkills:["TypeScript","Docker","Testing","Cloud"],technologies:["React","Node.js","Express","MongoDB","Docker"],projects:["Full-stack dashboard","Booking platform","Collaboration app"],prerequisites:["Frontend and backend fundamentals","Databases"],responsibilities:["Build user interfaces","Create APIs","Manage deployments"],related:["MERN Stack Developer","Frontend Developer","Backend Developer"] },
  { slug:"mern-stack-developer",title:"MERN Stack Developer",description:"Create applications using MongoDB, Express, React, and Node.js.",requiredSkills:["JavaScript","React","Node.js","Express","MongoDB","Git"],optionalSkills:["Redux","TypeScript","JWT","Testing"],technologies:["MongoDB","Express","React","Node.js","Vite"],projects:["Career platform","Real-time chat","Job marketplace"],prerequisites:["JavaScript","Web development","Database fundamentals"],responsibilities:["Build MERN features","Connect APIs","Manage application state"],related:["Full Stack Developer","Frontend Developer","Backend Developer"] },
  { slug:"dotnet-developer",title:".NET Developer",description:"Build enterprise applications and services with Microsoft .NET.",requiredSkills:["C#",".NET","SQL","REST APIs","Git"],optionalSkills:["Azure","Entity Framework","Angular","Docker"],technologies:["ASP.NET Core","SQL Server","Entity Framework","Azure"],projects:["Inventory system","Enterprise API","Cloud-hosted portal"],prerequisites:["C# fundamentals","Object-oriented programming","Databases"],responsibilities:["Develop services","Integrate databases","Maintain enterprise software"],related:["Backend Developer","Cloud Engineer","Full Stack Developer"] },
  { slug:"java-developer",title:"Java Developer",description:"Build reliable backend systems, enterprise services, and applications.",requiredSkills:["Java","Object-oriented Programming","SQL","Spring","REST APIs","Git"],optionalSkills:["Microservices","Docker","Kafka","JUnit"],technologies:["Spring Boot","Hibernate","Maven","PostgreSQL","Docker"],projects:["Spring REST service","Library management system","Microservices app"],prerequisites:["Java fundamentals","Databases","HTTP"],responsibilities:["Implement services","Model data","Write tested components"],related:["Backend Developer","Cloud Engineer","DevOps Engineer"] },
  { slug:"python-developer",title:"Python Developer",description:"Develop backend applications, automation, and data-enabled software.",requiredSkills:["Python","Data Structures","SQL","REST APIs","Git"],optionalSkills:["FastAPI","Django","Testing","Docker"],technologies:["Python","FastAPI","Django","PostgreSQL","pytest"],projects:["Automation toolkit","API service","Data report app"],prerequisites:["Python fundamentals","Programming concepts","Databases"],responsibilities:["Develop Python services","Automate work","Integrate data"],related:["Backend Developer","Data Analyst","DevOps Engineer"] },
  { slug:"data-analyst",title:"Data Analyst",description:"Turn structured data into insights for decisions and reporting.",requiredSkills:["Excel","SQL","Statistics","Python","Data Visualization"],optionalSkills:["Power BI","Tableau","ETL","Data Cleaning"],technologies:["SQL","Python","Pandas","Power BI","Tableau"],projects:["Sales dashboard","Customer churn analysis","KPI reporting"],prerequisites:["Statistics basics","SQL","Spreadsheet skills"],responsibilities:["Clean data","Create dashboards","Explain findings"],related:["Data Scientist","Business Intelligence Analyst","Python Developer"] },
  { slug:"data-scientist",title:"Data Scientist",description:"Analyze data and build statistical or machine-learning solutions.",requiredSkills:["Python","Statistics","SQL","Machine Learning","Data Visualization"],optionalSkills:["Deep Learning","Experimentation","Spark","Data Engineering"],technologies:["Python","Pandas","Scikit-learn","SQL","Jupyter"],projects:["Churn prediction","Demand forecasting","Recommendation prototype"],prerequisites:["Statistics","Python","Data analysis","Linear algebra"],responsibilities:["Analyze datasets","Train models","Communicate insights"],related:["Machine Learning Engineer","AI Engineer","Data Analyst"] },
  { slug:"machine-learning-engineer",title:"Machine Learning Engineer",description:"Build and deploy scalable machine-learning systems.",requiredSkills:["Python","Machine Learning","Data Structures","SQL","Model Deployment"],optionalSkills:["TensorFlow","PyTorch","MLOps","Cloud","Docker"],technologies:["Python","PyTorch","Scikit-learn","Docker","MLflow"],projects:["Image classifier","Model API","Training pipeline"],prerequisites:["Python","Statistics","Machine learning fundamentals"],responsibilities:["Train models","Build pipelines","Deploy predictions"],related:["AI Engineer","Data Scientist","Cloud Engineer"] },
  { slug:"ai-engineer",title:"AI Engineer",description:"Build applications powered by models, embeddings, and AI workflows.",requiredSkills:["Python","APIs","Machine Learning","Data Handling","Prompt Engineering"],optionalSkills:["RAG","Vector Databases","LLM Evaluation","Docker"],technologies:["Python","LangChain","Vector databases","LLM APIs","FastAPI"],projects:["Document assistant","AI support bot","Semantic search"],prerequisites:["Python","Machine learning basics","API development"],responsibilities:["Integrate AI APIs","Build retrieval workflows","Evaluate outputs"],related:["Machine Learning Engineer","Data Scientist","Python Developer"] },
  { slug:"cloud-engineer",title:"Cloud Engineer",description:"Design, operate, and secure cloud infrastructure and services.",requiredSkills:["Linux","Networking","Cloud Fundamentals","Infrastructure as Code","Git"],optionalSkills:["Kubernetes","Security","Databases","Monitoring"],technologies:["AWS","Azure","Terraform","Docker","Kubernetes"],projects:["Cloud-hosted app","Infrastructure module","Monitoring setup"],prerequisites:["Linux","Networking","Cloud concepts"],responsibilities:["Provision infrastructure","Automate operations","Maintain reliability"],related:["DevOps Engineer","Backend Developer","Cybersecurity Analyst"] },
  { slug:"devops-engineer",title:"DevOps Engineer",description:"Automate software delivery, infrastructure, and operational reliability.",requiredSkills:["Linux","Git","CI/CD","Docker","Networking","Scripting"],optionalSkills:["Kubernetes","Terraform","Cloud","Monitoring"],technologies:["GitHub Actions","Docker","Kubernetes","Terraform","Linux"],projects:["CI/CD pipeline","Container deployment","Infrastructure automation"],prerequisites:["Operating systems","Networking","Cloud basics"],responsibilities:["Automate releases","Manage infrastructure","Improve reliability"],related:["Cloud Engineer","Backend Developer","Cybersecurity Analyst"] },
  { slug:"cybersecurity-analyst",title:"Cybersecurity Analyst",description:"Identify vulnerabilities and help defend systems and applications.",requiredSkills:["Networking","Linux","Security Fundamentals","Incident Response","Security Tools"],optionalSkills:["Cloud Security","Scripting","Threat Analysis","Web Security"],technologies:["Wireshark","SIEM","Burp Suite","Linux","Nmap"],projects:["Log analysis report","Vulnerability scan","Incident response lab"],prerequisites:["Networking","Operating systems","Basic security"],responsibilities:["Monitor threats","Assess vulnerabilities","Document incidents"],related:["Cloud Engineer","DevOps Engineer","Backend Developer"] },
  { slug:"qa-automation-engineer",title:"QA Automation Engineer",description:"Build automated tests and quality processes for software releases.",requiredSkills:["JavaScript","Testing","APIs","Git","SQL"],optionalSkills:["Cypress","Playwright","CI/CD","Performance Testing"],technologies:["Playwright","Cypress","Postman","GitHub Actions","Jest"],projects:["Web automation suite","API test suite","CI quality pipeline"],prerequisites:["Software testing concepts","Programming","Web fundamentals"],responsibilities:["Automate tests","Report defects","Maintain quality pipelines"],related:["Frontend Developer","Backend Developer","DevOps Engineer"] },
  { slug:"uiux-designer",title:"UI/UX Designer",description:"Design usable interfaces and improve product experiences.",requiredSkills:["User Research","Wireframing","Prototyping","Figma","Usability"],optionalSkills:["HTML","CSS","Design Systems","Accessibility"],technologies:["Figma","FigJam","Adobe XD","Prototype tools"],projects:["Mobile app redesign","Design system","User research study"],prerequisites:["Design fundamentals","User-centered thinking"],responsibilities:["Research users","Create wireframes","Prototype interfaces"],related:["Frontend Developer","Full Stack Developer","Frontend Developer"] },
];

function normalize(value) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.map((item) => String(item || "").trim().toLowerCase()).filter(Boolean))];
}

function findCareer(titleOrSlug) {
  const key = String(titleOrSlug || "").trim().toLowerCase();
  return CAREERS.find((career) => career.slug === key || career.title.toLowerCase() === key) || null;
}

function recommendCareers(input = {}) {
  const userSkills = normalize([...(input.currentSkills || []), ...(input.preferredTechnologies || [])]);
  const interests = normalize(input.areasOfInterest);
  const explore = normalize(input.areasToExplore);

  const recommendations = CAREERS.map((career) => {
    const required = normalize(career.requiredSkills);
    const optional = normalize(career.optionalSkills);
    const matchedRequired = required.filter((skill) => userSkills.includes(skill.toLowerCase()));
    const matchedRequiredCorrect = matchedRequired.length;
    const matchedOptional = optional.filter((skill) => userSkills.includes(skill));
    const interestText = [...interests, ...explore].join(" ");
    const interestTerms = required.concat(optional).map((skill) => skill.toLowerCase());
    const interestMatches = interestTerms.filter((term) => interestText.includes(term)).length;

    const requiredScore = required.length ? (matchedRequiredCorrect / required.length) * 70 : 0;
    const optionalScore = optional.length ? (matchedOptional.length / optional.length) * 15 : 0;
    const interestScore = Math.min(interestMatches * 5, 15);
    const matchScore = Math.round(Math.max(0, Math.min(100, requiredScore + optionalScore + interestScore)));

    return {
      ...career,
      matchScore,
      matchedSkills: career.requiredSkills.filter((skill) => userSkills.includes(skill.toLowerCase())),
      missingSkills: career.requiredSkills.filter((skill) => !userSkills.includes(skill.toLowerCase())),
      optionalSkillsMatched: career.optionalSkills.filter((skill) => userSkills.includes(skill.toLowerCase())),
    };
  });

  return recommendations.sort((a, b) => b.matchScore - a.matchScore || a.title.localeCompare(b.title));
}

async function explainCareerRecommendation(career, input) {
  const prompt = buildJsonPrompt(
    'Explain this deterministic career recommendation. Return {"why":"string","nextSteps":["string"],"projectIdeas":["string"]}. Do not invent a match score or market claims.',
    JSON.stringify({ career, input }),
  );
  const data = await generateJson(prompt, { timeoutMs: 30000, maxOutputTokens: 3000 });
  return {
    why: String(data?.why || "").slice(0, 3000),
    nextSteps: Array.isArray(data?.nextSteps) ? data.nextSteps.slice(0, 10).map(String) : [],
    projectIdeas: Array.isArray(data?.projectIdeas) ? data.projectIdeas.slice(0, 10).map(String) : career.projects,
  };
}

async function explainCareerComparison(firstCareer, secondCareer) {
  const prompt = buildJsonPrompt(
    'Compare these two careers. Return {"summary":"string","similarities":["string"],"differences":["string"],"transitionAdvice":["string"]}. Do not invent salary or market-demand claims.',
    JSON.stringify({ firstCareer, secondCareer }),
  );
  const data = await generateJson(prompt, { timeoutMs: 30000, maxOutputTokens: 3000 });
  return {
    summary: String(data?.summary || "").slice(0, 3000),
    similarities: Array.isArray(data?.similarities) ? data.similarities.slice(0, 10).map(String) : [],
    differences: Array.isArray(data?.differences) ? data.differences.slice(0, 10).map(String) : [],
    transitionAdvice: Array.isArray(data?.transitionAdvice) ? data.transitionAdvice.slice(0, 10).map(String) : [],
  };
}

module.exports = { CAREERS, explainCareerComparison, explainCareerRecommendation, findCareer, recommendCareers };
