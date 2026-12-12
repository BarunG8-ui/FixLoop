import { Link } from "react-router-dom";
import { ArrowRight, ClipboardCheck, ShieldCheck } from "lucide-react";
import "./GrievancePortal.css";

const questions = [
  ["What is a grievance?", "A grievance is a concern about an institutional service, decision, or experience that you would like the institution to review."],
  ["Who can submit one?", "Students, teaching faculty, non-teaching staff, and institutional representatives may use the authenticated FixLoop grievance service."],
  ["How do I register?", "Sign in with your FixLoop account, open Grievance Redressal, select a category, and describe the concern and requested action."],
  ["How do I track a grievance?", "Sign in and open Grievance Tracking. Your records are available to your account and authorized institutional personnel."],
  ["What is a Grievance Reference ID?", "It is the reference generated when a grievance is saved successfully. Keep it for correspondence with institutional support."],
  ["What happens after submission?", "The grievance is recorded and can be reviewed and assigned by authorized personnel. Actions visible to you appear in its action history."],
  ["How are resolution deadlines set?", "Deadlines depend on the institution's configured service rules and holiday calendar. Contact institutional support for the current approved policy."],
  ["How is confidential information protected?", "Access is controlled by authenticated account, role, department, and grievance sensitivity. Do not include information unrelated to the concern."],
  ["What if my grievance is overdue?", "You may review its latest action history and contact institutional support. Reminder options depend on the workflow enabled by the institution."],
  ["Where can I get institutional support?", "Institutional contact details and approved policy text have not been configured for this portal. Please use the contact channel provided by your institution."],
];

export default function GrievancePortal() {
  return <main className="grievance-portal">
    <header className="gp-header">
      <Link className="gp-brand" to="/grievance" aria-label="FixLoop grievance portal">F <span>FixLoop</span></Link>
      <nav aria-label="Grievance portal navigation"><a href="#process">How it works</a><a href="#faq">FAQs</a><Link to="/login">Sign in</Link></nav>
    </header>
    <section className="gp-hero">
      <div className="gp-hero-copy"><p className="gp-eyebrow">INSTITUTIONAL GRIEVANCE REDRESSAL</p><h1>A clear path to raise a concern.</h1><p>Submit an institutional grievance, follow its progress, and review updates securely through FixLoop.</p><div className="gp-actions"><Link className="gp-primary" to="/grievance/register">Register a grievance <ArrowRight size={18}/></Link><Link className="gp-secondary" to="/grievance/track">Track a grievance</Link></div><small>Sign in is required to submit and view grievance records.</small></div>
      <div className="gp-hero-card" aria-label="Grievance process summary"><div className="gp-icon"><ShieldCheck size={25}/></div><h2>Your record stays protected</h2><p>Grievance details are available to the grievant and authorized institutional personnel according to FixLoop access controls.</p><div className="gp-step"><span>01</span><div><b>Register</b><small>Describe the concern and requested action.</small></div></div><div className="gp-step"><span>02</span><div><b>Review</b><small>Authorized personnel review and route the case.</small></div></div><div className="gp-step"><span>03</span><div><b>Track</b><small>Sign in to view status and recorded updates.</small></div></div></div>
    </section>
    <section className="gp-section" id="process"><div><p className="gp-eyebrow">WHO CAN USE FIXLOOP</p><h2>One institutional entry point</h2><p>Access is provided for the following stakeholder groups. Your account information is used where available.</p></div><div className="gp-stakeholders"><article><b>Students</b><span>Academic, examination, campus service, and other institutional concerns.</span></article><article><b>Teaching Faculty</b><span>Teaching and institutional workplace concerns.</span></article><article><b>Non-Teaching Staff</b><span>Administrative and institutional workplace concerns.</span></article><article><b>Institutional Representatives</b><span>Authorized institutional reporting and follow-up.</span></article></div></section>
    <section className="gp-policy"><ClipboardCheck size={24}/><div><h2>Policy and resolution timelines</h2><p>Resolution timelines and escalation rules are set by institutional configuration. As a public reference only, the e-Samadhan workflow describes 20 working days for student grievances, 15 for teaching and non-teaching staff, and 20 for higher education institution grievances. These are not asserted as FixLoop institutional policy. Approved FixLoop policy text and contact details are not currently configured here; ask your institution for its current policy.</p></div></section>
    <section className="gp-section gp-faq" id="faq"><div><p className="gp-eyebrow">HELP AND INFORMATION</p><h2>Frequently asked questions</h2></div><div>{questions.map(([question, answer]) => <details key={question}><summary>{question}</summary><p>{answer}</p></details>)}</div></section>
    <aside className="gp-antiragging"><div><p className="gp-eyebrow">SEPARATE OFFICIAL REPORTING ROUTE</p><h2>Anti-Ragging concerns</h2><p>Anti-Ragging reports are handled through the separate official national reporting system. A FixLoop institutional grievance does not replace that report.</p></div><div className="gp-official"><a href="https://www.antiragging.in/" target="_blank" rel="noreferrer">Open the official Anti-Ragging portal <ArrowRight size={17}/></a><span>National Anti-Ragging Helpline: <a href="tel:18001805522">1800-180-5522</a></span><span>Email: <a href="mailto:helpline@antiragging.in">helpline@antiragging.in</a></span></div></aside>
    <footer className="gp-footer"><span>FixLoop · Institutional Grievance Redressal</span><Link to="/login">Sign in to continue <ArrowRight size={15}/></Link></footer>
  </main>;
}
