import { Circle, ClipPath, Defs, Document, G, Image, Line, LinearGradient, Page, Path, Rect, Stop, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";

import type { Locale } from "@/features/locale/constants";

import type { CredentialView } from "../types";
import { encodeQr, qrPath } from "../lib/qr";
import { certificateCopy, fillCopy, formatCertificateDate } from "./copy";
import type { CertificateCopy } from "./copy";
import { containsCjk, displayHost, pieShares, verifyUrl } from "./model";

const PAGE_W = 841.89;
const PAGE_H = 595.28;
const PANEL_X = 661.5;
const PANEL_W = PAGE_W - PANEL_X;
const PANEL_CX = 753;
const HEAD = "#0B3425";
const PANEL = "#013B26";
const BAND = "#103B2F";
const GOLD = "#B8891F";
const GOLD_BRIGHT = "#E9B416";
const INK = "#1B2520";
const MUTED = "#66706B";
const RULE = "#B3CBB6";
const RULE_SOFT = "#CBD7D2";
const GRADE_COLORS = { red: "#F26A69", yellow: "#F5B83D", green: "#69CB7D", teal: "#05A98C" };
const GRADE_TEXT = { red: "#B83A3A", yellow: "#8A6100", green: "#1E8A3E", teal: "#0A7F68" };
const SLICE_COLORS: Readonly<Record<string, string>> = {
  environment: "#17A86B",
  social: "#10B5B0",
  governance: "#F5B731",
  data_evidence: "#3B82F0",
  reporting_action: "#7C5FD9",
};
const POINT_TEXT: Readonly<Record<string, string>> = {
  environment: "#13A05F",
  social: "#0FB0AB",
  governance: "#9A6A00",
  data_evidence: "#2F7DE8",
  reporting_action: "#7358D6",
};

export const CERT_SANS = "CertSans";
export const CERT_SERIF = "CertSerif";
export const CERT_CJK = "NotoSansSC";

interface Ctx {
  copy: CertificateCopy;
  sans: string;
  serif: string;
  cjk: boolean;
}

function makeCtx(locale: Locale): Ctx {
  const cjk = locale === "zh";
  return { copy: certificateCopy(locale), sans: cjk ? CERT_CJK : CERT_SANS, serif: cjk ? CERT_CJK : CERT_SERIF, cjk };
}

const styles = StyleSheet.create({
  page: { color: INK, backgroundColor: "#FFFFFF" },
});

interface Props {
  credential: CredentialView;
  origin: string;
  logoSrc: string;
  sealSrc: string;
  locale: Locale;
}

interface PageProps {
  credential: CredentialView;
  origin: string;
  logoSrc: string;
  sealSrc: string;
  c: Ctx;
}

interface TextAtProps {
  x: number;
  cy: number;
  size: number;
  font: string;
  weight?: number;
  color?: string;
  ls?: number;
  w?: number;
  align?: "left" | "center" | "right";
  lh?: number;
  children: string;
}

function TextAt({ x, cy, size, font, weight = 400, color = INK, ls = 0, w, align = "left", lh, children }: TextAtProps) {
  const box = w ?? 520;
  const left = align === "center" ? x - box / 2 : align === "right" ? x - box : x;
  return (
    <Text
      style={{
        position: "absolute",
        left,
        top: cy - size * 0.74,
        width: box,
        textAlign: align,
        fontFamily: font,
        fontWeight: weight,
        fontSize: size,
        color,
        letterSpacing: ls,
        lineHeight: lh,
      }}
    >
      {children}
    </Text>
  );
}

function polar(cx: number, cy: number, radius: number, fraction: number): [number, number] {
  const angle = fraction * Math.PI * 2 - Math.PI / 2;
  return [cx + radius * Math.cos(angle), cy + radius * Math.sin(angle)];
}

function arcPath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const [x1, y1] = polar(cx, cy, radius, from);
  const [x2, y2] = polar(cx, cy, radius, to);
  const large = to - from > 0.5 ? 1 : 0;
  return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

function slicePath(cx: number, cy: number, radius: number, from: number, to: number): string {
  const [x1, y1] = polar(cx, cy, radius, from);
  const [x2, y2] = polar(cx, cy, radius, to);
  const large = to - from > 0.5 ? 1 : 0;
  return `M${cx} ${cy}L${x1.toFixed(2)} ${y1.toFixed(2)}A${radius} ${radius} 0 ${large} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}Z`;
}

function QrCode({ url, size }: { url: string; size: number }) {
  const modules = encodeQr(url);
  const quiet = 2;
  const full = modules.length + quiet * 2;
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${full} ${full}`}>
      <Rect x={0} y={0} width={full} height={full} fill="#FFFFFF" />
      <Path d={qrPath(modules)} fill="#000000" transform={`translate(${quiet} ${quiet})`} />
    </Svg>
  );
}

function Pill({ label, c }: { label: string; c: Ctx }) {
  const width = 235;
  const height = 24;
  return (
    <View style={{ position: "absolute", left: 58, top: 311, width, height }}>
      <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
        <Defs>
          <LinearGradient id="pill" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#063A29" />
            <Stop offset="0.5" stopColor="#0B6A4A" />
            <Stop offset="1" stopColor="#063A29" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width} height={height} rx={3.5} ry={3.5} fill="url(#pill)" />
      </Svg>
      <Text
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width,
          height,
          textAlign: "center",
          paddingTop: 6.4,
          fontFamily: c.sans,
          fontWeight: 700,
          fontSize: c.cjk ? 10 : 11,
          color: "#FFFFFF",
          letterSpacing: 0.6,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function PanelDecor() {
  const cx = 750;
  const cy = 192;
  return (
    <Svg width={PANEL_W} height={PAGE_H - 1} viewBox={`${PANEL_X} 0 ${PANEL_W} ${PAGE_H - 1}`} style={{ position: "absolute", left: PANEL_X, top: 0 }}>
      <Defs>
        <ClipPath id="panelClip">
          <Rect x={PANEL_X} y={0} width={PANEL_W} height={PAGE_H} />
        </ClipPath>
      </Defs>
      <G clipPath="url(#panelClip)">
        {[78, 112, 150, 196].map((radius, index) => (
          <Circle key={radius} cx={cx} cy={cy} r={radius} fill="none" stroke="#FFFFFF" strokeOpacity={0.09 - index * 0.012} strokeWidth={0.7} />
        ))}
        <Circle cx={cx} cy={cy} r={59} fill="none" stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={0.7} />
        <Circle cx={cx} cy={cy} r={50} fill="none" stroke={GOLD_BRIGHT} strokeWidth={1.1} />
      </G>
    </Svg>
  );
}

function CoverPage({ credential, origin, logoSrc, sealSrc, c }: PageProps) {
  const url = verifyUrl(origin, credential.credentialId);
  const copy = c.copy;
  const industry = copy.industries[credential.industry] ?? "";
  const cjkName = containsCjk(credential.recipientName);
  const nameFont = cjkName ? CERT_CJK : c.serif;
  const levelLabel = String(credential.level).padStart(2, "0");
  const levelCopy = copy.levels[credential.level];
  const levelName = levelCopy?.name ?? credential.levelName;
  const grade = copy.grades[credential.grade] ?? credential.grade;
  const recipient = cjkName ? credential.recipientName : credential.recipientName.toLocaleUpperCase();
  const nameSize = Math.min(30.6, 567 / (Math.max(recipient.length, 1) * (cjkName ? 1.05 : 0.74)));
  const program = levelCopy?.program ?? "";
  const programSize = Math.min(17.2, 567 / (Math.max(program.length, 1) * 0.62));
  const summary = levelCopy?.summary ?? "";
  const extraLines = Math.max(0, Math.ceil((summary.length * (c.cjk ? 10 : 5.3)) / 560) - 2);
  const shift = extraLines * 13.6;
  const pillLabel = `${copy.levelWord} ${credential.level} / ${levelName.toUpperCase()}${industry === "" ? "" : ` · ${industry.toUpperCase()}`}`;
  return (
    <Page size="A4" orientation="landscape" style={{ ...styles.page, fontFamily: c.sans }}>
      <View style={{ position: "absolute", left: 0, top: 0, width: PANEL_X, height: 4.6, backgroundColor: BAND }} />
      <View style={{ position: "absolute", left: 29.8, top: 34, width: 1.4, height: 507, backgroundColor: GOLD }} />
      <Image src={logoSrc} style={{ position: "absolute", left: 58, top: 38, width: 190, height: 41.7 }} />
      <View style={{ position: "absolute", left: 58, top: 99.6, width: 567, height: 0.9, backgroundColor: RULE }} />
      <TextAt x={58} cy={119.8} size={8.6} font={c.sans} color={INK} ls={c.cjk ? 1.5 : 2.1}>{copy.eyebrow}</TextAt>
      <TextAt x={57} cy={153.7} size={c.cjk ? 34 : 38.8} font={c.serif} weight={700} color={HEAD}>{copy.title}</TextAt>
      <TextAt x={58} cy={183.9} size={copy.subtitle.length > 24 ? 12 : 17.6} font={c.serif} color={HEAD} ls={c.cjk ? 2 : 2.5}>{copy.subtitle}</TextAt>
      <TextAt x={58} cy={217} size={11} font={c.sans} color={INK}>{copy.certify}</TextAt>
      <TextAt x={57} cy={246} size={nameSize} font={nameFont} weight={700} color={HEAD} w={580}>{recipient}</TextAt>
      <View style={{ position: "absolute", left: 58, top: 271.6, width: 567, height: 1, backgroundColor: GOLD }} />
      <TextAt x={58} cy={292} size={programSize} font={c.sans} weight={700} color={INK} w={580}>{program}</TextAt>
      <Pill label={pillLabel} c={c} />
      <Text
        style={{
          position: "absolute",
          left: 58,
          top: 342.6,
          width: 562,
          fontFamily: c.sans,
          fontSize: c.cjk ? 10 : 10.3,
          lineHeight: 1.32,
          color: INK,
        }}
      >
        {summary}
      </Text>
      {[
        { x: 59, label: copy.credentialId, value: credential.credentialId, font: CERT_SANS, w: 190 },
        { x: 275, label: copy.issueDate, value: formatCertificateDate(credential.issuedAt, copy), font: c.sans, w: 150 },
        { x: 433, label: copy.assessmentResult, value: `${Math.round(credential.scoreTotal)} / 100  |  ${grade}`, font: c.sans, w: 190 },
      ].map((item) => (
        <View key={item.label}>
          <TextAt x={item.x} cy={391.5 + shift} size={7.4} font={c.sans} weight={700} color={INK} ls={1.3} w={190}>{item.label}</TextAt>
          <TextAt x={item.x} cy={409 + shift} size={11} font={item.font} weight={c.cjk && item.font === c.sans ? 700 : 600} color={INK} w={item.w}>{item.value}</TextAt>
        </View>
      ))}
      <Image src={sealSrc} style={{ position: "absolute", left: 53, top: 433, width: 113, height: 111.8 }} />
      <TextAt x={195} cy={477.4} size={7.9} font={c.sans} weight={700} color={INK} ls={1.35} w={250}>{copy.onlineVerification}</TextAt>
      <TextAt x={195} cy={495} size={10.4} font={CERT_SANS} color={INK} w={260}>{`${displayHost(origin)}/verify/${credential.credentialId}`}</TextAt>
      <TextAt x={470} cy={477.4} size={7.9} font={c.sans} weight={700} color={INK} ls={1.35} w={170}>{copy.competencyTranscript}</TextAt>
      <TextAt x={470} cy={495} size={10.1} font={c.sans} color={MUTED} w={170}>{copy.detailsOnPage2}</TextAt>
      <View style={{ position: "absolute", left: 30, top: 556.2, width: 595, height: 0.9, backgroundColor: RULE }} />
      <TextAt x={30.5} cy={569} size={7.2} font={c.sans} color={INK} w={420}>{copy.framework}</TextAt>
      <View style={{ position: "absolute", left: PANEL_X, top: 0, width: PANEL_W, height: PAGE_H, backgroundColor: PANEL }} />
      <PanelDecor />
      <View style={{ position: "absolute", left: 675.5, top: 34, width: 1, height: 523, backgroundColor: GOLD }} />
      <TextAt x={PANEL_CX} cy={62.1} size={9} font={c.sans} weight={700} color="#FFFFFF" ls={2.4} w={170} align="center">{copy.sideTitle}</TextAt>
      <TextAt x={PANEL_CX} cy={81.4} size={8.1} font={c.sans} color="#E6EFEA" ls={1.5} w={170} align="center">{copy.sideSubtitle}</TextAt>
      <TextAt x={750} cy={167.2} size={9.2} font={c.sans} weight={600} color={GOLD_BRIGHT} ls={2.5} w={100} align="center">{copy.levelWord}</TextAt>
      <TextAt x={750} cy={202.3} size={47.5} font={CERT_SERIF} weight={700} color="#FFFFFF" w={100} align="center">{levelLabel}</TextAt>
      <TextAt x={PANEL_CX} cy={278.5} size={levelName.length > 14 ? 9.5 : 10.6} font={c.sans} weight={700} color="#FFFFFF" ls={1} w={172} align="center">{levelName.toUpperCase()}</TextAt>
      <TextAt x={PANEL_CX} cy={300} size={8} font={c.sans} color="#E6EFEA" ls={0.8} w={172} align="center">{(levelCopy?.tagline ?? "").toUpperCase()}</TextAt>
      <Svg width={100} height={12} viewBox="0 0 100 12" style={{ position: "absolute", left: 703, top: 318.9 }}>
        <Line x1={7} y1={6} x2={93} y2={6} stroke="#CFE0D8" strokeWidth={0.9} />
        {[1, 2, 3, 4, 5].map((level, index) => (
          <Circle
            key={level}
            cx={7 + index * 21.5}
            cy={6}
            r={level === credential.level ? 4.1 : 3.6}
            fill={level === credential.level ? GOLD_BRIGHT : PANEL}
            stroke={level === credential.level ? GOLD_BRIGHT : "#FFFFFF"}
            strokeWidth={0.9}
          />
        ))}
      </Svg>
      <View style={{ position: "absolute", left: 698.4, top: 363.3, width: 107.4, height: 107.4, backgroundColor: "#FFFFFF", borderRadius: 5, alignItems: "center", justifyContent: "center" }}>
        <QrCode url={url} size={98} />
      </View>
      <TextAt x={PANEL_CX} cy={483} size={9.1} font={c.sans} weight={700} color="#FFFFFF" ls={1.6} w={172} align="center">{copy.scanLine1}</TextAt>
      <TextAt x={PANEL_CX} cy={496} size={9.1} font={c.sans} weight={700} color="#FFFFFF" ls={1.6} w={172} align="center">{copy.scanLine2}</TextAt>
      <TextAt x={PANEL_CX} cy={512.4} size={10} font={CERT_SANS} color="#FFFFFF" w={172} align="center">{displayHost(origin)}</TextAt>
      <TextAt x={PANEL_CX} cy={560.5} size={8.6} font={c.sans} color="#E6EFEA" ls={1.5} w={172} align="center">01 / 02</TextAt>
    </Page>
  );
}

interface TopTextProps {
  x: number;
  top: number;
  size: number;
  font: string;
  weight?: number;
  color?: string;
  ls?: number;
  w?: number;
  align?: "left" | "center" | "right";
  children: string;
}

function TopText({ x, top, size, font, weight = 400, color = INK, ls = 0, w, align = "left", children }: TopTextProps) {
  const box = w ?? 400;
  const left = align === "center" ? x - box / 2 : align === "right" ? x - box : x;
  return (
    <Text style={{ position: "absolute", left, top, width: box, textAlign: align, fontFamily: font, fontWeight: weight, fontSize: size, color, letterSpacing: ls }}>
      {children}
    </Text>
  );
}

function ScoreRing({ score }: { score: number }) {
  const size = 126;
  const center = size / 2;
  const radius = 53;
  const fraction = Math.max(0, Math.min(1, score / 100));
  const [tx1, ty1] = polar(center, center, radius - 6.5, 0.8);
  const [tx2, ty2] = polar(center, center, radius + 6.5, 0.8);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={center} cy={center} r={radius} fill="none" stroke="#E6ECE8" strokeWidth={10} />
      {fraction >= 0.999 ? (
        <Circle cx={center} cy={center} r={radius} fill="none" stroke={BAND} strokeWidth={10} />
      ) : fraction > 0 ? (
        <Path d={arcPath(center, center, radius, 0, fraction)} fill="none" stroke={BAND} strokeWidth={10} />
      ) : null}
      <Line x1={tx1} y1={ty1} x2={tx2} y2={ty2} stroke="#B79F66" strokeWidth={2} />
    </Svg>
  );
}

function DomainPie({ credential, c }: { credential: CredentialView; c: Ctx }) {
  const { slices, total } = pieShares(credential.domains);
  const cx = 326;
  const cy = 242;
  const radius = 49;
  const starts = slices.map((_, i) => slices.slice(0, i).reduce((sum, item) => sum + item.share / 100, 0));
  return (
    <View>
      {slices.length === 0 ? (
        <TopText x={cx} top={cy - 6} size={7.4} font={c.sans} color={MUTED} w={110} align="center">{c.copy.noDomainPoints}</TopText>
      ) : (
        <Svg width={PAGE_W} height={PAGE_H - 1} viewBox={`0 0 ${PAGE_W} ${PAGE_H - 1}`} style={{ position: "absolute", left: 0, top: 0 }}>
          {slices.length === 1 ? (
            <Circle cx={cx} cy={cy} r={radius} fill={SLICE_COLORS[slices[0]?.domain ?? ""] ?? BAND} />
          ) : (
            slices.map((slice, i) => {
              const from = starts[i] ?? 0;
              return (
                <Path key={slice.domain} d={slicePath(cx, cy, radius, from, from + slice.share / 100)} fill={SLICE_COLORS[slice.domain] ?? BAND} stroke="#FFFFFF" strokeWidth={0.9} />
              );
            })
          )}
        </Svg>
      )}
      {slices.map((slice, i) => {
        const mid = (starts[i] ?? 0) + slice.share / 200;
        const [lx, ly] = polar(cx, cy, radius * (slices.length === 1 ? 0 : 0.62), mid);
        return (
          <TopText key={`l${slice.domain}`} x={lx} top={ly - 5.2} size={7.6} font={c.sans} weight={700} color={slice.domain === "governance" ? "#1D2A24" : "#FFFFFF"} w={40} align="center">
            {`${slice.share.toFixed(1)}%`}
          </TopText>
        );
      })}
      {credential.domains.map((item, index) => {
        const slice = slices.find((candidate) => candidate.domain === item.domain);
        const rowCy = 208.7 + index * 18;
        return (
          <View key={item.domain}>
            <Svg width={6} height={6} viewBox="0 0 6 6" style={{ position: "absolute", left: 388, top: rowCy - 3 }}>
              <Circle cx={3} cy={3} r={2.8} fill={SLICE_COLORS[item.domain] ?? BAND} />
            </Svg>
            <TopText x={398} top={rowCy - 4.3} size={6} font={c.sans} color={INK} w={72}>{c.copy.domains[item.domain] ?? item.domain}</TopText>
            <TopText x={489} top={rowCy - 4.6} size={6.3} font={c.sans} weight={700} color={INK} w={40} align="right">
              {slice === undefined ? c.copy.notApplicable : `${slice.share.toFixed(1)}%`}
            </TopText>
          </View>
        );
      })}
      <TopText x={369} top={308.9} size={6.6} font={c.sans} color={MUTED} w={190} align="center">
        {total > 0 ? fillCopy(c.copy.shareOfPoints, { total }) : c.copy.noPointsAcross}
      </TopText>
    </View>
  );
}

const CHART = { left: 525.5, right: 776, y0: 302.1, y100: 198.1, first: 538, step: 56.4 };

function ProfileChart({ credential, c }: { credential: CredentialView; c: Ctx }) {
  const y = (score: number): number => CHART.y0 - (score / 100) * (CHART.y0 - CHART.y100);
  const x = (index: number): number => CHART.first + index * CHART.step;
  const points = credential.domains.map((item, index) => ({ item, index }));
  const segments: { item: CredentialView["domains"][number]; index: number }[][] = [];
  let current: { item: CredentialView["domains"][number]; index: number }[] = [];
  for (const point of points) {
    if (point.item.score === null) {
      if (current.length > 0) {
        segments.push(current);
        current = [];
      }
    } else {
      current.push(point);
    }
  }
  if (current.length > 0) {
    segments.push(current);
  }
  return (
    <View>
      <Svg width={PAGE_W} height={PAGE_H - 1} viewBox={`0 0 ${PAGE_W} ${PAGE_H - 1}`} style={{ position: "absolute", left: 0, top: 0 }}>
        {[20, 40, 60, 80, 100].map((tick) => (
          <Line key={tick} x1={CHART.left} y1={y(tick)} x2={CHART.right} y2={y(tick)} stroke="#E4E8E5" strokeWidth={0.6} />
        ))}
        {segments.map((segment) =>
          segment.length > 1 ? (
            <Path
              key={`a${segment[0]?.index ?? 0}`}
              d={`${segment.map((point, order) => `${order === 0 ? "M" : "L"}${x(point.index).toFixed(1)} ${y(point.item.score ?? 0).toFixed(1)}`).join("")}L${x(segment[segment.length - 1]?.index ?? 0).toFixed(1)} ${CHART.y0}L${x(segment[0]?.index ?? 0).toFixed(1)} ${CHART.y0}Z`}
              fill="#EFF3F0"
            />
          ) : null,
        )}
        <Line x1={CHART.left} y1={CHART.y0} x2={CHART.right} y2={CHART.y0} stroke="#D3D9D5" strokeWidth={0.7} />
        <Line x1={CHART.left} y1={y(80)} x2={CHART.right} y2={y(80)} stroke="#B8A25F" strokeWidth={0.8} strokeDasharray="3.2 2.4" />
        {segments.map((segment) =>
          segment.length > 1 ? (
            <Path
              key={`s${segment[0]?.index ?? 0}`}
              d={segment.map((point, order) => `${order === 0 ? "M" : "L"}${x(point.index).toFixed(1)} ${y(point.item.score ?? 0).toFixed(1)}`).join("")}
              fill="none"
              stroke={BAND}
              strokeWidth={1.7}
            />
          ) : null,
        )}
        {points.map(({ item, index }) =>
          item.score === null ? null : (
            <Circle key={item.domain} cx={x(index)} cy={y(item.score)} r={2.7} fill={SLICE_COLORS[item.domain] ?? BAND} stroke="#FFFFFF" strokeWidth={0.7} />
          ),
        )}
      </Svg>
      {[0, 20, 40, 60, 80, 100].map((tick) => (
        <TopText key={`t${tick}`} x={518} top={y(tick) - 4.3} size={6.3} font={c.sans} color={MUTED} w={24} align="right">{String(tick)}</TopText>
      ))}
      {points.map(({ item, index }) =>
        item.score === null ? (
          <TopText key={`n${item.domain}`} x={x(index)} top={y(0) - 14} size={6.3} font={c.sans} color={MUTED} w={50} align="center">{c.copy.notApplicable}</TopText>
        ) : (
          <TopText key={`v${item.domain}`} x={x(index)} top={y(item.score) - 17.2} size={7.5} font={c.sans} weight={700} color={POINT_TEXT[item.domain] ?? INK} w={40} align="center">
            {String(Math.round(item.score))}
          </TopText>
        ),
      )}
      {points.map(({ item, index }) => (
        <TopText key={`c${item.domain}`} x={x(index)} top={310.6} size={6} font={c.sans} color={MUTED} w={42} align="center">
          {c.copy.domains[item.domain] ?? item.domain}
        </TopText>
      ))}
    </View>
  );
}

function GradeBar({ score, c }: { score: number; c: Ctx }) {
  const left = 54;
  const width = 734;
  const parts = [
    { from: 0, to: 60, color: GRADE_COLORS.red, text: GRADE_TEXT.red, label: "0-59", name: "Not yet passed" },
    { from: 60, to: 80, color: GRADE_COLORS.yellow, text: GRADE_TEXT.yellow, label: "60-79", name: "Developing" },
    { from: 80, to: 90, color: GRADE_COLORS.green, text: GRADE_TEXT.green, label: "80-89", name: "Proficient" },
    { from: 90, to: 100, color: GRADE_COLORS.teal, text: GRADE_TEXT.teal, label: "90-100", name: "Distinction" },
  ];
  const clamped = Math.max(0, Math.min(100, score));
  const markerX = left + (clamped / 100) * width;
  return (
    <View>
      <View style={{ position: "absolute", left, top: 349, width, height: 9, flexDirection: "row" }}>
        {parts.map((part) => (
          <View key={part.label} style={{ width: ((part.to - part.from) / 100) * width, height: 9, backgroundColor: part.color }} />
        ))}
      </View>
      {parts.map((part) => {
        const center = left + (((part.from + part.to) / 2) / 100) * width;
        return (
          <View key={`l${part.label}`}>
            <TopText x={center} top={364.4} size={7.1} font={c.sans} weight={700} color={part.text} w={90} align="center">{c.cjk ? part.label.replace("-", "–") : part.label}</TopText>
            <TopText x={center} top={376.1} size={6.5} font={c.sans} weight={400} color={MUTED} w={110} align="center">{c.copy.grades[part.name] ?? part.name}</TopText>
          </View>
        );
      })}
      <Svg width={8} height={6} viewBox="0 0 8 6" style={{ position: "absolute", left: markerX - 4, top: 342 }}>
        <Path d="M0 0L8 0L4 6Z" fill={BAND} />
      </Svg>
      <TopText x={markerX} top={327.6} size={7.5} font={c.sans} weight={700} color={BAND} w={40} align="center">{String(Math.round(score))}</TopText>
    </View>
  );
}

function PathwayCards({ credential, c }: { credential: CredentialView; c: Ctx }) {
  const copy = c.copy;
  const gap = 5.5;
  const cardW = (734 - gap * 4) / 5;
  return (
    <View>
      {[1, 2, 3, 4, 5].map((level, index) => {
        const item = copy.levels[level];
        const active = level === credential.level;
        const left = 54 + index * (cardW + gap);
        return (
          <View key={level}>
            <View
              style={{
                position: "absolute",
                left,
                top: 420,
                width: cardW,
                height: 122,
                borderRadius: 4,
                borderWidth: active ? 1.4 : 0.7,
                borderColor: active ? BAND : "#D6DDD9",
                backgroundColor: active ? "#EAF0EC" : "#FAFAF8",
                overflow: "hidden",
              }}
            >
              <View style={{ height: 3.2, backgroundColor: active ? BAND : "#D5DED9" }} />
            </View>
            <TopText x={left + 11} top={433.4} size={7.1} font={c.sans} weight={700} color={active ? BAND : "#56615B"} ls={0.65} w={cardW - 16}>
              {`${copy.levelWord} ${String(level).padStart(2, "0")}`}
            </TopText>
            <TopText x={left + 11} top={(item?.name.length ?? 0) > 16 ? 450.7 : 449.7} size={(item?.name.length ?? 0) > 16 ? 7.9 : 8.7} font={c.sans} weight={700} color={active ? BAND : INK} w={cardW - 16}>{item?.name ?? ""}</TopText>
            <TopText x={left + 11} top={470.2} size={7.3} font={c.sans} color={MUTED} w={cardW - 16}>{copy.passRange}</TopText>
            <View style={{ position: "absolute", left: left + 11, top: 487, width: cardW - 22, height: 0.7, backgroundColor: "#D5DAD6" }} />
            <Text style={{ position: "absolute", left: left + 11, top: 495.4, width: cardW - 29, fontFamily: c.sans, fontSize: c.cjk ? 7.6 : 8, lineHeight: 1.36, color: MUTED }}>
              {item?.text ?? ""}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

function TranscriptPage({ credential, logoSrc, c }: PageProps) {
  const copy = c.copy;
  const cjkName = containsCjk(credential.recipientName);
  const nameFont = cjkName ? CERT_CJK : c.sans;
  const industry = copy.industries[credential.industry] ?? "";
  const levelName = copy.levels[credential.level]?.name ?? credential.levelName;
  const grade = copy.grades[credential.grade] ?? credential.grade;
  const score = Math.round(credential.scoreTotal);
  const recipient = cjkName ? credential.recipientName : credential.recipientName.toLocaleUpperCase();
  const labelLs = c.cjk ? 0.8 : 0.85;
  return (
    <Page size="A4" orientation="landscape" style={{ ...styles.page, fontFamily: c.sans }}>
      <View style={{ position: "absolute", left: 0, top: 0, width: PAGE_W, height: 4, backgroundColor: BAND }} />
      <View style={{ position: "absolute", left: 26.4, top: 32, width: 1.4, height: 533, backgroundColor: GOLD }} />
      <Image src={logoSrc} style={{ position: "absolute", left: 54, top: 35.2, width: 161, height: 35.3 }} />
      <TopText x={788} top={35.9} size={8.5} font={nameFont} weight={700} color={BAND} w={260} align="right">{recipient}</TopText>
      <TopText x={788} top={52.8} size={7.7} font={CERT_SANS} color={MUTED} w={260} align="right">{credential.credentialId}</TopText>
      <View style={{ position: "absolute", left: 54, top: 87.6, width: 734, height: 0.9, backgroundColor: RULE_SOFT }} />
      <TopText x={54} top={99.1} size={c.cjk ? 25 : 27} font={c.serif} weight={700} color={BAND} w={700}>{copy.transcriptTitle}</TopText>
      <TopText x={54} top={141} size={8.4} font={c.sans} color={MUTED} ls={c.cjk ? 0 : 0.23} w={730}>
        {`${copy.levelWord} ${credential.level} ${c.cjk ? "–" : "-"} ${levelName.toUpperCase()}${industry === "" ? "" : ` · ${industry.toUpperCase()}`}  |  ${copy.transcriptMeta}`}
      </TopText>
      <TopText x={54} top={168.3} size={8.1} font={c.sans} weight={700} color={BAND} ls={labelLs} w={190}>{copy.overallResult}</TopText>
      <TopText x={250} top={168.3} size={8.1} font={c.sans} weight={700} color={BAND} ls={labelLs} w={240}>{copy.domainShare}</TopText>
      <TopText x={511} top={168.3} size={8.1} font={c.sans} weight={700} color={BAND} ls={labelLs} w={200}>{copy.competencyProfile}</TopText>
      <TopText x={788} top={169.8} size={6.7} font={c.sans} color={MUTED} w={120} align="right">{copy.passShort}</TopText>
      <View style={{ position: "absolute", left: 69, top: 178, width: 126, height: 126 }}>
        <ScoreRing score={credential.scoreTotal} />
      </View>
      <TopText x={132} top={213.7} size={33} font={c.sans} weight={700} color={BAND} w={110} align="center">{String(score)}</TopText>
      <TopText x={132} top={259.4} size={9} font={c.sans} color={MUTED} ls={1} w={110} align="center">/ 100</TopText>
      <TopText x={132} top={306.6} size={8.8} font={c.sans} weight={700} color="#B29A62" ls={0.8} w={150} align="center">{grade.toUpperCase()}</TopText>
      <TopText x={132} top={324.2} size={7.3} font={c.sans} color={MUTED} w={150} align="center">{copy.passScoreFull}</TopText>
      <DomainPie credential={credential} c={c} />
      <ProfileChart credential={credential} c={c} />
      <GradeBar score={credential.scoreTotal} c={c} />
      <TopText x={54} top={398.1} size={8.3} font={c.sans} weight={700} color={BAND} ls={labelLs} w={400}>{copy.pathwayTitle}</TopText>
      <TopText x={788} top={398.7} size={7.8} font={c.sans} color={MUTED} w={200} align="right">{fillCopy(copy.certifiedLevel, { level: String(credential.level).padStart(2, "0") })}</TopText>
      <PathwayCards credential={credential} c={c} />
      <TopText x={54} top={552.1} size={7.4} font={c.sans} color={MUTED} w={734}>{copy.pathwayNote}</TopText>
      <View style={{ position: "absolute", left: 54, top: 567.8, width: 734, height: 0.8, backgroundColor: RULE_SOFT }} />
      <TopText x={54} top={575.6} size={6.9} font={c.sans} color={MUTED} w={640}>{`${weightText(credential.domains, copy)} ${copy.pieNote}`}</TopText>
      <TopText x={788} top={574.4} size={8} font={c.sans} color={MUTED} ls={1} w={100} align="right">02 / 02</TopText>
    </Page>
  );
}

function weightText(domains: CredentialView["domains"], copy: CertificateCopy): string {
  const maxes = domains.filter((item) => item.max > 0).map((item) => item.max);
  const equal = maxes.length > 0 && maxes.every((value) => value === maxes[0]);
  return equal ? copy.weightEqual : copy.weightUneven;
}

export function CertificateDocument(props: Props) {
  const c = makeCtx(props.locale);
  const page = { credential: props.credential, origin: props.origin, logoSrc: props.logoSrc, sealSrc: props.sealSrc, c };
  return (
    <Document
      title={`ESG Report Online - ${props.credential.credentialId}`}
      author="ESG Report Online"
      subject={`${c.copy.levelWord} ${props.credential.level} ${c.copy.levels[props.credential.level]?.name ?? props.credential.levelName}`}
      language={props.locale === "zh" ? "zh-CN" : props.locale}
    >
      <CoverPage {...page} />
      <TranscriptPage {...page} />
    </Document>
  );
}
