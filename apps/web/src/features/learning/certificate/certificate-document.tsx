import { Circle, Document, Image, Line, Page, Path, Rect, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";

import type { CredentialView } from "../types";
import { encodeQr, qrPath } from "../lib/qr";
import {
  DOMAIN_COLORS,
  DOMAIN_NAMES,
  INDUSTRY_NAMES,
  PATHWAY,
  PROGRAM_SUMMARIES,
  PROGRAM_TITLES,
  containsCjk,
  displayHost,
  formatIssueDate,
  pieShares,
  verifyUrl,
  weightNote,
} from "./model";

const GREEN = "#0E3B2E";
const GREEN_SOFT = "#E8F0EC";
const GOLD = "#C79A3B";
const INK = "#16241E";
const MUTED = "#5E6B65";
const LINE = "#D5DDD8";
const PAGE_W = 841.89;
const PAGE_H = 595.28;
const PANEL_W = 196;

export const CERT_SANS = "DejaVuSans";
export const CERT_SERIF = "DejaVuSerif";
export const CERT_CJK = "NotoSansSC";

const styles = StyleSheet.create({
  page: { fontFamily: CERT_SANS, color: INK, backgroundColor: "#FFFFFF" },
  eyebrow: { fontSize: 7, letterSpacing: 1.4, color: MUTED },
  label: { fontSize: 6.5, letterSpacing: 1, color: MUTED },
  value: { fontSize: 9, fontWeight: 700, color: INK, marginTop: 4 },
});

interface Props {
  credential: CredentialView;
  origin: string;
  logoSrc: string;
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

function CoverPage({ credential, origin, logoSrc }: Props) {
  const url = verifyUrl(origin, credential.credentialId);
  const industry = INDUSTRY_NAMES[credential.industry] ?? "";
  const nameFont = containsCjk(credential.recipientName) ? CERT_CJK : CERT_SERIF;
  const levelLabel = String(credential.level).padStart(2, "0");
  const pathway = PATHWAY[credential.level - 1];
  return (
    <Page size="A4" orientation="landscape" style={styles.page}>
      <View style={{ position: "absolute", left: 0, top: 0, width: PAGE_W - PANEL_W, height: 4, backgroundColor: GREEN }} />
      <View style={{ position: "absolute", left: 40, top: 34 }}>
        <Image src={logoSrc} style={{ width: 150, height: 33.6 }} />
      </View>
      <View style={{ position: "absolute", left: 40, top: 100, width: PAGE_W - PANEL_W - 90 }}>
        <Text style={styles.eyebrow}>ESG LEARNING & CERTIFICATION</Text>
        <Text style={{ fontFamily: CERT_SERIF, fontWeight: 700, fontSize: 30, color: GREEN, marginTop: 10 }}>
          CERTIFICATE
        </Text>
        <Text style={{ fontFamily: CERT_SERIF, fontWeight: 700, fontSize: 13, color: GREEN, marginTop: 2, letterSpacing: 1 }}>
          OF COMPLETION
        </Text>
        <Text style={{ fontSize: 8, color: MUTED, marginTop: 20 }}>This is to certify that</Text>
        <Text
          style={{
            fontFamily: nameFont,
            fontWeight: 700,
            fontSize: credential.recipientName.length > 34 ? 20 : 26,
            color: GREEN,
            marginTop: 6,
          }}
        >
          {credential.recipientName}
        </Text>
        <View style={{ height: 1, backgroundColor: LINE, marginTop: 12, marginBottom: 12 }} />
        <Text style={{ fontFamily: CERT_SERIF, fontWeight: 700, fontSize: 13, color: INK }}>
          {PROGRAM_TITLES[credential.level] ?? ""}
        </Text>
        <View
          style={{
            marginTop: 10,
            backgroundColor: GREEN,
            borderRadius: 3,
            paddingVertical: 5,
            paddingHorizontal: 14,
            alignSelf: "flex-start",
          }}
        >
          <Text style={{ fontSize: 8, fontWeight: 700, color: "#FFFFFF", letterSpacing: 0.8 }}>
            {`LEVEL ${credential.level} / ${credential.levelName.toUpperCase()}${industry === "" ? "" : ` · ${industry.toUpperCase()}`}`}
          </Text>
        </View>
        <Text style={{ fontSize: 8, color: MUTED, marginTop: 10, lineHeight: 1.5, maxWidth: 440 }}>
          {PROGRAM_SUMMARIES[credential.level] ?? ""}
        </Text>
        <View style={{ flexDirection: "row", marginTop: 20, gap: 36 }}>
          <View>
            <Text style={styles.label}>CREDENTIAL ID</Text>
            <Text style={styles.value}>{credential.credentialId}</Text>
          </View>
          <View>
            <Text style={styles.label}>ISSUE DATE</Text>
            <Text style={styles.value}>{formatIssueDate(credential.issuedAt)}</Text>
          </View>
          <View>
            <Text style={styles.label}>ASSESSMENT RESULT</Text>
            <Text style={styles.value}>{`${Math.round(credential.scoreTotal)} / 100  |  ${credential.grade}`}</Text>
          </View>
        </View>
        <View style={{ flexDirection: "row", marginTop: 30, alignItems: "center", gap: 28 }}>
          <View
            style={{
              width: 78,
              height: 78,
              borderRadius: 39,
              backgroundColor: GOLD,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                width: 66,
                height: 66,
                borderRadius: 33,
                borderWidth: 1.5,
                borderColor: "#F5E3B3",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: CERT_SERIF, fontWeight: 700, fontSize: 18, color: "#FFFFFF" }}>ESG</Text>
              <Text style={{ fontSize: 4.5, color: "#FFFFFF", letterSpacing: 0.6, marginTop: 1 }}>REPORT ONLINE</Text>
            </View>
          </View>
          <View>
            <Text style={styles.label}>ONLINE CREDENTIAL VERIFICATION</Text>
            <Text style={{ fontSize: 8, marginTop: 5, color: INK }}>{`${displayHost(origin)}/verify/${credential.credentialId}`}</Text>
          </View>
          <View>
            <Text style={styles.label}>COMPETENCY TRANSCRIPT</Text>
            <Text style={{ fontSize: 8, marginTop: 5, color: MUTED }}>Assessment details on page 02</Text>
          </View>
        </View>
      </View>
      <View style={{ position: "absolute", left: 40, bottom: 22, width: PAGE_W - PANEL_W - 80 }}>
        <View style={{ height: 0.8, backgroundColor: GOLD, marginBottom: 6 }} />
        <Text style={{ fontSize: 6, color: MUTED }}>Issued under the ESG Report Online learning and competency framework.</Text>
      </View>
      <View
        style={{
          position: "absolute",
          right: 0,
          top: 0,
          width: PANEL_W,
          height: PAGE_H,
          backgroundColor: GREEN,
          alignItems: "center",
          paddingTop: 40,
        }}
      >
        <Text style={{ fontSize: 8, letterSpacing: 1.6, color: "#FFFFFF", fontWeight: 700 }}>ESG LEARNING</Text>
        <Text style={{ fontSize: 6.5, letterSpacing: 1.2, color: "#B8CCC3", marginTop: 4 }}>CREDENTIAL</Text>
        <View
          style={{
            marginTop: 28,
            width: 92,
            height: 92,
            borderRadius: 46,
            borderWidth: 1.2,
            borderColor: GOLD,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontSize: 6.5, letterSpacing: 1.4, color: GOLD }}>LEVEL</Text>
          <Text style={{ fontFamily: CERT_SERIF, fontSize: 32, color: "#FFFFFF" }}>{levelLabel}</Text>
        </View>
        <Text style={{ marginTop: 18, fontSize: 9, fontWeight: 700, color: "#FFFFFF", letterSpacing: 0.8 }}>
          {credential.levelName.toUpperCase()}
        </Text>
        <Text style={{ marginTop: 4, fontSize: 5.5, color: "#B8CCC3", letterSpacing: 0.8, textAlign: "center", paddingHorizontal: 12 }}>
          {(pathway?.text ?? "").toUpperCase()}
        </Text>
        <Svg width={80} height={12} style={{ marginTop: 12 }}>
          <Line x1={6} y1={6} x2={74} y2={6} stroke="#5E8575" strokeWidth={0.8} />
          {PATHWAY.map((item, index) => (
            <Circle
              key={item.level}
              cx={6 + index * 17}
              cy={6}
              r={item.level === credential.level ? 3.4 : 2.4}
              fill={item.level === credential.level ? GOLD : GREEN}
              stroke={item.level === credential.level ? GOLD : "#8FB0A2"}
              strokeWidth={0.8}
            />
          ))}
        </Svg>
        <View style={{ marginTop: 24, backgroundColor: "#FFFFFF", borderRadius: 6, padding: 8 }}>
          <QrCode url={url} size={96} />
        </View>
        <Text style={{ marginTop: 10, fontSize: 6.5, color: "#FFFFFF", letterSpacing: 1, fontWeight: 700 }}>SCAN TO VERIFY</Text>
        <Text style={{ fontSize: 6.5, color: "#FFFFFF", letterSpacing: 1, fontWeight: 700, marginTop: 2 }}>CREDENTIAL</Text>
        <Text style={{ marginTop: 4, fontSize: 6.5, color: "#B8CCC3" }}>{displayHost(origin)}</Text>
        <Text style={{ position: "absolute", bottom: 22, fontSize: 7, color: "#B8CCC3", letterSpacing: 1 }}>01 / 02</Text>
      </View>
    </Page>
  );
}

function ScoreRing({ score }: { score: number }) {
  const size = 118;
  const center = size / 2;
  const radius = 46;
  const fraction = Math.max(0, Math.min(1, score / 100));
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle cx={center} cy={center} r={radius} fill="none" stroke="#E4EAE6" strokeWidth={9} />
      {fraction >= 0.999 ? (
        <Circle cx={center} cy={center} r={radius} fill="none" stroke={GREEN} strokeWidth={9} />
      ) : fraction > 0 ? (
        <Path d={arcPath(center, center, radius, 0, fraction)} fill="none" stroke={GREEN} strokeWidth={9} />
      ) : null}
    </Svg>
  );
}

function DomainPie({ credential }: { credential: CredentialView }) {
  const { slices, total } = pieShares(credential.domains);
  const size = 104;
  const center = size / 2;
  let cursor = 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
      {slices.length === 0 ? (
        <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontSize: 7, color: MUTED, textAlign: "center" }}>No domain points earned yet</Text>
        </View>
      ) : (
        <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {slices.length === 1 ? (
            <Circle cx={center} cy={center} r={48} fill={DOMAIN_COLORS[slices[0]?.domain ?? ""] ?? GREEN} />
          ) : (
            slices.map((slice) => {
              const from = cursor;
              cursor += slice.share / 100;
              return (
                <Path
                  key={slice.domain}
                  d={slicePath(center, center, 48, from, cursor)}
                  fill={DOMAIN_COLORS[slice.domain] ?? GREEN}
                  stroke="#FFFFFF"
                  strokeWidth={1.2}
                />
              );
            })
          )}
        </Svg>
      )}
      <View style={{ gap: 7 }}>
        {credential.domains.map((item) => {
          const slice = slices.find((candidate) => candidate.domain === item.domain);
          return (
            <View key={item.domain} style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View style={{ width: 5, height: 5, borderRadius: 2.5, backgroundColor: DOMAIN_COLORS[item.domain] ?? GREEN }} />
              <Text style={{ fontSize: 6, width: 62 }}>{DOMAIN_NAMES[item.domain] ?? item.domain}</Text>
              <Text style={{ fontSize: 6, fontWeight: 700 }}>{slice === undefined ? "N/A" : `${slice.share.toFixed(1)}%`}</Text>
            </View>
          );
        })}
        <Text style={{ fontSize: 5.5, color: MUTED, marginTop: 2 }}>
          {total > 0 ? `Share of ${total} points earned across domains` : "No points earned across domains"}
        </Text>
      </View>
    </View>
  );
}

function ProfileChart({ credential }: { credential: CredentialView }) {
  const width = 250;
  const height = 118;
  const left = 22;
  const top = 14;
  const plotW = width - left - 6;
  const plotH = height - top - 30;
  const x = (index: number): number => left + (plotW / (credential.domains.length - 1 || 1)) * index;
  const y = (score: number): number => top + plotH - (score / 100) * plotH;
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
    <Svg width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
      {[0, 20, 40, 60, 80, 100].map((tick) => (
        <Line key={tick} x1={left} y1={y(tick)} x2={left + plotW} y2={y(tick)} stroke="#E4EAE6" strokeWidth={0.5} />
      ))}
      <Line x1={left} y1={y(80)} x2={left + plotW} y2={y(80)} stroke={GOLD} strokeWidth={0.8} strokeDasharray="3 2" />
      {[0, 20, 40, 60, 80, 100].map((tick) => (
        <Text key={`t${tick}`} x={left - 4} y={y(tick) + 2} style={{ fontSize: 5, fontFamily: CERT_SANS }} fill={MUTED} textAnchor="end">
          {String(tick)}
        </Text>
      ))}
      {segments.map((segment) =>
        segment.length > 1 ? (
          <Path
            key={`s${segment[0]?.index ?? 0}`}
            d={segment.map((point, order) => `${order === 0 ? "M" : "L"}${x(point.index).toFixed(1)} ${y(point.item.score ?? 0).toFixed(1)}`).join("")}
            fill="none"
            stroke={GREEN}
            strokeWidth={1.2}
          />
        ) : null,
      )}
      {points.map(({ item, index }) =>
        item.score === null ? null : (
          <Circle key={item.domain} cx={x(index)} cy={y(item.score)} r={2.4} fill={DOMAIN_COLORS[item.domain] ?? GREEN} />
        ),
      )}
      {points.map(({ item, index }) =>
        item.score === null ? (
          <Text key={`n${item.domain}`} x={x(index)} y={y(0) - 4} style={{ fontSize: 5.5, fontFamily: CERT_SANS }} fill={MUTED} textAnchor="middle">
            N/A
          </Text>
        ) : (
          <Text key={`v${item.domain}`} x={x(index)} y={y(item.score) - 5} style={{ fontSize: 6, fontWeight: 700, fontFamily: CERT_SANS }} fill={INK} textAnchor="middle">
            {String(Math.round(item.score))}
          </Text>
        ),
      )}
    </Svg>
  );
}

function GradeBar({ score, grade }: { score: number; grade: string }) {
  const width = PAGE_W - 80;
  const parts = [
    { from: 0, to: 60, color: "#E86A64", label: "0-59", name: "Not yet passed" },
    { from: 60, to: 80, color: "#F4B731", label: "60-79", name: "Developing" },
    { from: 80, to: 90, color: "#6BC17C", label: "80-89", name: "Proficient" },
    { from: 90, to: 100, color: "#1A9E7E", label: "90-100", name: "Distinction" },
  ];
  const markerX = (Math.max(0, Math.min(100, score)) / 100) * width;
  return (
    <View style={{ width }}>
      <View style={{ flexDirection: "row", height: 8 }}>
        {parts.map((part) => (
          <View key={part.label} style={{ width: ((part.to - part.from) / 100) * width, backgroundColor: part.color }} />
        ))}
      </View>
      <View style={{ flexDirection: "row", marginTop: 6 }}>
        {parts.map((part) => (
          <View key={part.label} style={{ width: ((part.to - part.from) / 100) * width, alignItems: "center" }}>
            <Text style={{ fontSize: 6, fontWeight: part.name === grade ? 700 : 400 }}>{part.label}</Text>
            <Text style={{ fontSize: 5.5, color: MUTED, marginTop: 1 }}>{part.name}</Text>
          </View>
        ))}
      </View>
      <View style={{ position: "absolute", left: markerX - 6, top: -9, alignItems: "center", width: 12 }}>
        <Svg width={8} height={6} viewBox="0 0 8 6">
          <Path d="M0 0L8 0L4 6Z" fill={INK} />
        </Svg>
      </View>
      <Text style={{ position: "absolute", left: markerX - 15, top: -21, width: 30, textAlign: "center", fontSize: 7, fontWeight: 700 }}>
        {String(Math.round(score))}
      </Text>
    </View>
  );
}

function TranscriptPage({ credential, logoSrc }: Props) {
  const nameFont = containsCjk(credential.recipientName) ? CERT_CJK : CERT_SANS;
  const industry = INDUSTRY_NAMES[credential.industry] ?? "";
  const score = Math.round(credential.scoreTotal);
  return (
    <Page size="A4" orientation="landscape" style={{ ...styles.page, paddingHorizontal: 40 }}>
      <View style={{ position: "absolute", left: 0, top: 0, width: PAGE_W, height: 4, backgroundColor: GREEN }} />
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 26 }}>
        <Image src={logoSrc} style={{ width: 130, height: 29 }} />
        <View style={{ alignItems: "flex-end" }}>
          <Text style={{ fontFamily: nameFont, fontSize: 7.5, fontWeight: 700, color: GREEN }}>
            {credential.recipientName.toUpperCase()}
          </Text>
          <Text style={{ fontSize: 6.5, color: MUTED, marginTop: 3 }}>{credential.credentialId}</Text>
        </View>
      </View>
      <View style={{ height: 0.6, backgroundColor: LINE, marginTop: 14 }} />
      <Text style={{ fontFamily: CERT_SERIF, fontWeight: 700, fontSize: 22, color: GREEN, marginTop: 14 }}>
        COMPETENCY TRANSCRIPT
      </Text>
      <Text style={{ fontSize: 6.5, letterSpacing: 0.8, color: MUTED, marginTop: 6 }}>
        {`LEVEL ${credential.level} - ${credential.levelName.toUpperCase()}${industry === "" ? "" : ` · ${industry.toUpperCase()}`}  |  ASSESSMENT RESULTS & CERTIFICATION PATHWAY`}
      </Text>
      <View style={{ flexDirection: "row", marginTop: 18, gap: 18 }}>
        <View style={{ width: 150 }}>
          <Text style={styles.label}>OVERALL RESULT</Text>
          <View style={{ marginTop: 8, alignItems: "center", justifyContent: "center", width: 118, height: 118 }}>
            <ScoreRing score={credential.scoreTotal} />
            <View style={{ position: "absolute", alignItems: "center" }}>
              <Text style={{ fontFamily: CERT_SERIF, fontWeight: 700, fontSize: 30, color: GREEN }}>{String(score)}</Text>
              <Text style={{ fontSize: 6.5, color: MUTED }}>/ 100</Text>
            </View>
          </View>
          <Text style={{ marginTop: 6, width: 118, textAlign: "center", fontSize: 7.5, fontWeight: 700, color: GOLD, letterSpacing: 0.8 }}>
            {credential.grade.toUpperCase()}
          </Text>
          <Text style={{ width: 118, textAlign: "center", fontSize: 6, color: MUTED, marginTop: 3 }}>Pass score: 80 / 100</Text>
        </View>
        <View style={{ width: 250 }}>
          <Text style={styles.label}>DOMAIN SCORE SHARE</Text>
          <View style={{ marginTop: 14 }}>
            <DomainPie credential={credential} />
          </View>
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
            <Text style={styles.label}>COMPETENCY PROFILE</Text>
            <Text style={{ fontSize: 6, color: MUTED }}>Pass: 80</Text>
          </View>
          <View style={{ marginTop: 6 }}>
            <ProfileChart credential={credential} />
          </View>
          <View style={{ flexDirection: "row", width: 250, marginLeft: 22, marginTop: -2 }}>
            {credential.domains.map((item) => (
              <Text key={item.domain} style={{ flex: 1, fontSize: 5, color: MUTED, textAlign: "center" }}>
                {DOMAIN_NAMES[item.domain] ?? item.domain}
              </Text>
            ))}
          </View>
        </View>
      </View>
      <View style={{ marginTop: 34 }}>
        <GradeBar score={credential.scoreTotal} grade={credential.grade} />
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 40 }}>
        <Text style={styles.label}>FIVE-LEVEL CERTIFICATION PATHWAY</Text>
        <Text style={{ fontSize: 6.5, color: MUTED }}>{`Certified level: ${String(credential.level).padStart(2, "0")} / 05`}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
        {PATHWAY.map((item) => {
          const active = item.level === credential.level;
          return (
            <View
              key={item.level}
              style={{
                flex: 1,
                borderRadius: 3,
                borderWidth: active ? 1.2 : 0.6,
                borderColor: active ? GREEN : LINE,
                backgroundColor: active ? GREEN_SOFT : "#FAFBFA",
                padding: 8,
                minHeight: 78,
              }}
            >
              <Text style={{ fontSize: 5.5, letterSpacing: 1, color: MUTED }}>{`LEVEL ${String(item.level).padStart(2, "0")}`}</Text>
              <Text style={{ fontSize: 8, fontWeight: 700, marginTop: 5 }}>{item.name}</Text>
              <Text style={{ fontSize: 5.5, color: MUTED, marginTop: 4 }}>Pass score: 80-100</Text>
              <Text style={{ fontSize: 5.5, color: MUTED, marginTop: 5, lineHeight: 1.4 }}>{item.text}</Text>
            </View>
          );
        })}
      </View>
      <Text style={{ fontSize: 6, color: MUTED, marginTop: 8 }}>
        Each level requires its own assessment and practical tasks. A high score alone does not confer a higher level.
      </Text>
      <View style={{ position: "absolute", left: 40, right: 40, bottom: 20 }}>
        <View style={{ height: 0.6, backgroundColor: LINE, marginBottom: 6 }} />
        <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
          <Text style={{ fontSize: 5.5, color: MUTED, maxWidth: 560 }}>
            {`${weightNote(credential.domains)} Pie shares = domain points / total domain points. Results apply to this level.`}
          </Text>
          <Text style={{ fontSize: 6.5, color: MUTED, letterSpacing: 1 }}>02 / 02</Text>
        </View>
      </View>
    </Page>
  );
}

export function CertificateDocument(props: Props) {
  return (
    <Document
      title={`ESG Report Online - ${props.credential.credentialId}`}
      author="ESG Report Online"
      subject={`Level ${props.credential.level} ${props.credential.levelName}`}
    >
      <CoverPage {...props} />
      <TranscriptPage {...props} />
    </Document>
  );
}
