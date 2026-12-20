import type { Locale } from "@/features/locale/constants";

export interface CertificateCopy {
  eyebrow: string;
  title: string;
  subtitle: string;
  certify: string;
  levelWord: string;
  credentialId: string;
  issueDate: string;
  assessmentResult: string;
  onlineVerification: string;
  competencyTranscript: string;
  detailsOnPage2: string;
  framework: string;
  sideTitle: string;
  sideSubtitle: string;
  scanLine1: string;
  scanLine2: string;
  reportOnline: string;
  noDomainPoints: string;
  shareOfPoints: string;
  noPointsAcross: string;
  notApplicable: string;
  transcriptTitle: string;
  transcriptMeta: string;
  overallResult: string;
  passScoreFull: string;
  domainShare: string;
  competencyProfile: string;
  passShort: string;
  pathwayTitle: string;
  certifiedLevel: string;
  passRange: string;
  pathwayNote: string;
  weightEqual: string;
  weightUneven: string;
  pieNote: string;
  levels: Readonly<Record<number, { name: string; tagline: string; text: string; program: string; summary: string }>>;
  domains: Readonly<Record<string, string>>;
  industries: Readonly<Record<string, string>>;
  grades: Readonly<Record<string, string>>;
  months: readonly string[];
  dateFormat: "dmy" | "zh";
}

const EN: CertificateCopy = {
  eyebrow: "ESG LEARNING & CERTIFICATION",
  title: "CERTIFICATE",
  subtitle: "OF COMPLETION",
  certify: "This is to certify that",
  levelWord: "LEVEL",
  credentialId: "CREDENTIAL ID",
  issueDate: "ISSUE DATE",
  assessmentResult: "ASSESSMENT RESULT",
  onlineVerification: "ONLINE CREDENTIAL VERIFICATION",
  competencyTranscript: "COMPETENCY TRANSCRIPT",
  detailsOnPage2: "Assessment details on page 02",
  framework: "Issued under the ESG Report Online learning and competency framework.",
  sideTitle: "ESG LEARNING",
  sideSubtitle: "CREDENTIAL",
  scanLine1: "SCAN TO VERIFY",
  scanLine2: "CREDENTIAL",
  reportOnline: "REPORT ONLINE",
  noDomainPoints: "No domain points earned yet",
  shareOfPoints: "Share of {total} total domain points",
  noPointsAcross: "No points earned across domains",
  notApplicable: "N/A",
  transcriptTitle: "COMPETENCY TRANSCRIPT",
  transcriptMeta: "ASSESSMENT RESULTS & CERTIFICATION PATHWAY",
  overallResult: "OVERALL RESULT",
  passScoreFull: "Pass score: 80 / 100",
  domainShare: "DOMAIN SCORE SHARE",
  competencyProfile: "COMPETENCY PROFILE",
  passShort: "Pass: 80",
  pathwayTitle: "FIVE-LEVEL CERTIFICATION PATHWAY",
  certifiedLevel: "Certified level: {level} / 05",
  passRange: "Pass score: 80-100",
  pathwayNote: "Each level requires its own assessment and practical tasks. A high score alone does not confer a higher level.",
  weightEqual: "Domain scores are equally weighted.",
  weightUneven: "Domain scores are weighted by the points available in each domain. N/A means the exam had no question in that domain.",
  pieNote: "Pie shares = domain points / total domain points. Results apply to this level.",
  levels: {
    1: { name: "Foundation", tagline: "ESG Foundations", text: "Core ESG concepts and basic data collection.", program: "ESG Foundations & Report Basics", summary: "has successfully completed the required learning and assessment in core ESG concepts, basic data collection and the use of ESG Report Online." },
    2: { name: "Practitioner", tagline: "Applied ESG Reporting", text: "ESG reporting, supporting evidence and action plans.", program: "ESG Reporting & Practical Application", summary: "has successfully completed the required learning and assessment in data standardisation, evidence management, ESG reporting and action planning using ESG Report Online." },
    3: { name: "ESG Lead", tagline: "ESG Strategy & Leadership", text: "Cross-functional strategy, KPIs and implementation.", program: "ESG Leadership & Implementation", summary: "has successfully completed the required learning and assessment in cross-functional ESG strategy, KPI setting and implementation using ESG Report Online." },
    4: { name: "Industry Specialist", tagline: "Industry-Specific ESG", text: "Industry-specific ESG project and technical defence.", program: "Industry-Specific ESG Practice", summary: "has successfully completed the required learning and assessment in industry-specific ESG practice and technical defence using ESG Report Online." },
    5: { name: "Expert & Educator", tagline: "Expert Practice & Teaching", text: "Documented projects, teaching and expert presentation.", program: "ESG Expertise & Education", summary: "has successfully completed the required learning and assessment in ESG expertise, project documentation and teaching using ESG Report Online." },
  },
  domains: { environment: "Environment", social: "Social", governance: "Governance", data_evidence: "Data & Evidence", reporting_action: "Reporting & Action" },
  industries: { general: "", manufacturing: "Manufacturing", education: "Education", food: "Food", hospitality: "Hospitality" },
  grades: { "Not yet passed": "Not yet passed", Developing: "Developing", Proficient: "Proficient", Distinction: "Distinction" },
  months: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  dateFormat: "dmy",
};

const VI: CertificateCopy = {
  eyebrow: "HỌC TẬP & CHỨNG NHẬN ESG",
  title: "CHỨNG NHẬN",
  subtitle: "HOÀN THÀNH",
  certify: "Chứng nhận năng lực cho Anh/Chị:",
  levelWord: "CẤP",
  credentialId: "MÃ CHỨNG NHẬN",
  issueDate: "NGÀY CẤP",
  assessmentResult: "KẾT QUẢ ĐÁNH GIÁ",
  onlineVerification: "XÁC THỰC CHỨNG NHẬN TRỰC TUYẾN",
  competencyTranscript: "BẢNG NĂNG LỰC",
  detailsOnPage2: "Chi tiết đánh giá ở trang 02",
  framework: "Được cấp theo khung học tập và năng lực của ESG Report Online.",
  sideTitle: "HỌC TẬP ESG",
  sideSubtitle: "CHỨNG NHẬN",
  scanLine1: "QUÉT MÃ ĐỂ XÁC THỰC",
  scanLine2: "CHỨNG NHẬN",
  reportOnline: "REPORT ONLINE",
  noDomainPoints: "Chưa có điểm theo nhóm năng lực",
  shareOfPoints: "Tỷ trọng trên tổng {total} điểm các nhóm năng lực",
  noPointsAcross: "Chưa có điểm ở các nhóm năng lực",
  notApplicable: "N/A",
  transcriptTitle: "BẢNG NĂNG LỰC",
  transcriptMeta: "KẾT QUẢ ĐÁNH GIÁ & LỘ TRÌNH CHỨNG NHẬN",
  overallResult: "KẾT QUẢ CHUNG",
  passScoreFull: "Điểm đạt: 80 / 100",
  domainShare: "TỶ TRỌNG ĐIỂM THEO NHÓM",
  competencyProfile: "HỒ SƠ NĂNG LỰC",
  passShort: "Đạt: 80",
  pathwayTitle: "LỘ TRÌNH CHỨNG NHẬN 5 CẤP",
  certifiedLevel: "Cấp được chứng nhận: {level} / 05",
  passRange: "Điểm đạt: 80-100",
  pathwayNote: "Mỗi cấp yêu cầu bài đánh giá và bài thực hành riêng. Điểm cao không tự động nâng lên cấp cao hơn.",
  weightEqual: "Điểm các nhóm năng lực có trọng số bằng nhau.",
  weightUneven: "Điểm các nhóm năng lực được tính theo số điểm của từng nhóm. N/A nghĩa là bài thi không có câu hỏi thuộc nhóm đó.",
  pieNote: "Tỷ trọng = điểm nhóm / tổng điểm các nhóm. Kết quả áp dụng cho cấp này.",
  levels: {
    1: { name: "Nền tảng", tagline: "Nền tảng ESG", text: "Khái niệm ESG cốt lõi và thu thập dữ liệu cơ bản.", program: "Nền tảng ESG & Cơ bản về báo cáo", summary: "đã hoàn thành chương trình học và bài đánh giá về khái niệm ESG cốt lõi, thu thập dữ liệu cơ bản và cách sử dụng ESG Report Online." },
    2: { name: "Thực hành", tagline: "Báo cáo ESG ứng dụng", text: "Báo cáo ESG, bằng chứng và kế hoạch hành động.", program: "Báo cáo ESG & Ứng dụng thực tiễn", summary: "đã hoàn thành chương trình học và bài đánh giá về chuẩn hóa dữ liệu, quản lý bằng chứng, báo cáo ESG và lập kế hoạch hành động bằng ESG Report Online." },
    3: { name: "Trưởng nhóm ESG", tagline: "Chiến lược & Lãnh đạo ESG", text: "Chiến lược liên phòng ban, KPI và triển khai.", program: "Lãnh đạo & Triển khai ESG", summary: "đã hoàn thành chương trình học và bài đánh giá về chiến lược ESG liên phòng ban, thiết lập KPI và triển khai bằng ESG Report Online." },
    4: { name: "Chuyên gia ngành", tagline: "ESG theo ngành", text: "Dự án ESG theo ngành và bảo vệ chuyên môn.", program: "Thực hành ESG theo ngành", summary: "đã hoàn thành chương trình học và bài đánh giá về thực hành ESG theo ngành và bảo vệ chuyên môn bằng ESG Report Online." },
    5: { name: "Chuyên gia & Giảng viên", tagline: "Chuyên môn & Giảng dạy", text: "Dự án có tài liệu, giảng dạy và trình bày chuyên môn.", program: "Chuyên môn & Giảng dạy ESG", summary: "đã hoàn thành chương trình học và bài đánh giá về chuyên môn ESG, lập tài liệu dự án và giảng dạy bằng ESG Report Online." },
  },
  domains: { environment: "Môi trường", social: "Xã hội", governance: "Quản trị", data_evidence: "Dữ liệu & Bằng chứng", reporting_action: "Báo cáo & Hành động" },
  industries: { general: "", manufacturing: "Sản xuất", education: "Giáo dục", food: "Thực phẩm", hospitality: "Dịch vụ lưu trú" },
  grades: { "Not yet passed": "Chưa đạt", Developing: "Đang phát triển", Proficient: "Thành thạo", Distinction: "Xuất sắc" },
  months: ["tháng 1", "tháng 2", "tháng 3", "tháng 4", "tháng 5", "tháng 6", "tháng 7", "tháng 8", "tháng 9", "tháng 10", "tháng 11", "tháng 12"],
  dateFormat: "dmy",
};

const FR: CertificateCopy = {
  eyebrow: "FORMATION ET CERTIFICATION ESG",
  title: "CERTIFICAT",
  subtitle: "DE RÉUSSITE",
  certify: "Il est certifié que",
  levelWord: "NIVEAU",
  credentialId: "N° DE CERTIFICAT",
  issueDate: "DATE D'ÉMISSION",
  assessmentResult: "RÉSULTAT DE L'ÉVALUATION",
  onlineVerification: "VÉRIFICATION EN LIGNE",
  competencyTranscript: "RELEVÉ DE COMPÉTENCES",
  detailsOnPage2: "Détails de l'évaluation en page 02",
  framework: "Délivré dans le cadre de formation et de compétences d'ESG Report Online.",
  sideTitle: "FORMATION ESG",
  sideSubtitle: "CERTIFICAT",
  scanLine1: "SCANNER POUR VÉRIFIER",
  scanLine2: "LE CERTIFICAT",
  reportOnline: "REPORT ONLINE",
  noDomainPoints: "Aucun point obtenu par domaine",
  shareOfPoints: "Part des {total} points totaux des domaines",
  noPointsAcross: "Aucun point obtenu dans les domaines",
  notApplicable: "N/A",
  transcriptTitle: "RELEVÉ DE COMPÉTENCES",
  transcriptMeta: "RÉSULTATS DE L'ÉVALUATION ET PARCOURS DE CERTIFICATION",
  overallResult: "RÉSULTAT GLOBAL",
  passScoreFull: "Note de réussite : 80 / 100",
  domainShare: "RÉPARTITION PAR DOMAINE",
  competencyProfile: "PROFIL DE COMPÉTENCES",
  passShort: "Seuil : 80",
  pathwayTitle: "PARCOURS DE CERTIFICATION EN CINQ NIVEAUX",
  certifiedLevel: "Niveau certifié : {level} / 05",
  passRange: "Note de réussite : 80-100",
  pathwayNote: "Chaque niveau exige sa propre évaluation et ses travaux pratiques. Une note élevée ne confère pas à elle seule un niveau supérieur.",
  weightEqual: "Les notes des domaines ont le même poids.",
  weightUneven: "Les notes des domaines sont pondérées par les points disponibles dans chaque domaine. N/A signifie que l'examen ne comportait aucune question dans ce domaine.",
  pieNote: "Part = points du domaine / total des points. Les résultats s'appliquent à ce niveau.",
  levels: {
    1: { name: "Fondations", tagline: "Fondamentaux ESG", text: "Concepts ESG essentiels et collecte de données de base.", program: "Fondamentaux ESG et bases du reporting", summary: "a suivi avec succès la formation et l'évaluation requises sur les concepts ESG essentiels, la collecte de données de base et l'utilisation d'ESG Report Online." },
    2: { name: "Praticien", tagline: "Reporting ESG appliqué", text: "Reporting ESG, justificatifs et plans d'action.", program: "Reporting ESG et application pratique", summary: "a suivi avec succès la formation et l'évaluation requises sur la standardisation des données, la gestion des justificatifs, le reporting ESG et la planification d'actions avec ESG Report Online." },
    3: { name: "Responsable ESG", tagline: "Stratégie & Leadership ESG", text: "Stratégie transversale, indicateurs clés et mise en œuvre.", program: "Leadership et mise en œuvre ESG", summary: "a suivi avec succès la formation et l'évaluation requises sur la stratégie ESG transversale, la définition d'indicateurs clés et la mise en œuvre avec ESG Report Online." },
    4: { name: "Spécialiste sectoriel", tagline: "ESG sectoriel", text: "Projet ESG sectoriel et soutenance technique.", program: "Pratique ESG sectorielle", summary: "a suivi avec succès la formation et l'évaluation requises sur la pratique ESG sectorielle et la soutenance technique avec ESG Report Online." },
    5: { name: "Expert et formateur", tagline: "Expertise & Enseignement", text: "Projets documentés, enseignement et présentation d'expert.", program: "Expertise et enseignement ESG", summary: "a suivi avec succès la formation et l'évaluation requises sur l'expertise ESG, la documentation de projets et l'enseignement avec ESG Report Online." },
  },
  domains: { environment: "Environnement", social: "Social", governance: "Gouvernance", data_evidence: "Données et preuves", reporting_action: "Reporting et action" },
  industries: { general: "", manufacturing: "Industrie", education: "Éducation", food: "Alimentaire", hospitality: "Hôtellerie" },
  grades: { "Not yet passed": "Non atteint", Developing: "En progression", Proficient: "Maîtrisé", Distinction: "Distinction" },
  months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"],
  dateFormat: "dmy",
};

const ZH: CertificateCopy = {
  eyebrow: "ESG 学习与认证",
  title: "结业证书",
  subtitle: "CERTIFICATE OF COMPLETION",
  certify: "兹证明",
  levelWord: "等级",
  credentialId: "证书编号",
  issueDate: "颁发日期",
  assessmentResult: "评估结果",
  onlineVerification: "在线证书验证",
  competencyTranscript: "能力成绩单",
  detailsOnPage2: "评估详情见第 02 页",
  framework: "依据 ESG Report Online 学习与能力框架颁发。",
  sideTitle: "ESG 学习",
  sideSubtitle: "认证",
  scanLine1: "扫码验证",
  scanLine2: "证书",
  reportOnline: "REPORT ONLINE",
  noDomainPoints: "尚未获得领域得分",
  shareOfPoints: "占各领域总分 {total} 分的比例",
  noPointsAcross: "各领域暂无得分",
  notApplicable: "N/A",
  transcriptTitle: "能力成绩单",
  transcriptMeta: "评估结果与认证路径",
  overallResult: "总体结果",
  passScoreFull: "及格分：80 / 100",
  domainShare: "各领域得分占比",
  competencyProfile: "能力概况",
  passShort: "及格：80",
  pathwayTitle: "五级认证路径",
  certifiedLevel: "已认证等级：{level} / 05",
  passRange: "及格分：80–100",
  pathwayNote: "每个等级都需要单独的评估和实操任务。仅凭高分不能获得更高等级。",
  weightEqual: "各领域得分权重相同。",
  weightUneven: "各领域得分按该领域的可得分数加权。N/A 表示考试中该领域没有题目。",
  pieNote: "占比 = 领域得分 / 各领域总得分。结果仅适用于本等级。",
  levels: {
    1: { name: "基础", tagline: "ESG 基础", text: "ESG 核心概念与基础数据收集。", program: "ESG 基础与报告入门", summary: "已顺利完成 ESG 核心概念、基础数据收集及 ESG Report Online 使用方面的必修学习与评估。" },
    2: { name: "实践", tagline: "ESG 报告实务", text: "ESG 报告、佐证材料与行动计划。", program: "ESG 报告与实践应用", summary: "已顺利完成使用 ESG Report Online 进行数据标准化、佐证管理、ESG 报告和行动规划方面的必修学习与评估。" },
    3: { name: "ESG 负责人", tagline: "ESG 战略与领导力", text: "跨部门战略、关键指标与落地实施。", program: "ESG 领导力与实施", summary: "已顺利完成使用 ESG Report Online 进行跨部门 ESG 战略、关键指标设定和落地实施方面的必修学习与评估。" },
    4: { name: "行业专家", tagline: "行业 ESG", text: "行业 ESG 项目与技术答辩。", program: "行业 ESG 实务", summary: "已顺利完成使用 ESG Report Online 进行行业 ESG 实务与技术答辩方面的必修学习与评估。" },
    5: { name: "专家与讲师", tagline: "专家实践与教学", text: "项目文档、教学与专家展示。", program: "ESG 专业与教育", summary: "已顺利完成使用 ESG Report Online 进行 ESG 专业能力、项目文档和教学方面的必修学习与评估。" },
  },
  domains: { environment: "环境", social: "社会", governance: "治理", data_evidence: "数据与佐证", reporting_action: "报告与行动" },
  industries: { general: "", manufacturing: "制造业", education: "教育", food: "食品", hospitality: "酒店业" },
  grades: { "Not yet passed": "未通过", Developing: "发展中", Proficient: "熟练", Distinction: "优秀" },
  months: ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"],
  dateFormat: "zh",
};

const COPY: Readonly<Record<Locale, CertificateCopy>> = { en: EN, vi: VI, fr: FR, zh: ZH };

export function certificateCopy(locale: Locale): CertificateCopy {
  return COPY[locale];
}

export function fillCopy(template: string, vars: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{(\w+)\}/gu, (_, key: string) => String(vars[key] ?? ""));
}

export function formatCertificateDate(iso: string, copy: CertificateCopy): string {
  const date = new Date(iso);
  const day = date.getUTCDate();
  const month = date.getUTCMonth();
  const year = date.getUTCFullYear();
  if (copy.dateFormat === "zh") {
    return `${year}年${month + 1}月${day}日`;
  }
  return `${String(day).padStart(2, "0")} ${copy.months[month] ?? ""} ${year}`;
}

export function levelLabel(locale: Locale, level: number, fallback: string): string {
  return certificateCopy(locale).levels[level]?.name ?? fallback;
}

export function gradeLabel(locale: Locale, grade: string): string {
  return certificateCopy(locale).grades[grade] ?? grade;
}
