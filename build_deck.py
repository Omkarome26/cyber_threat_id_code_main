import os
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE

# ─── COLOR PALETTE (MATCHING REFERENCE PDF) ───
COLOR_WHITE = RGBColor(255, 255, 255)
COLOR_TEXT_MAIN = RGBColor(15, 23, 42)      # Dark Slate/Navy #0F172A
COLOR_TEXT_MUTED = RGBColor(71, 85, 105)    # Muted Slate #475569
COLOR_TEXT_LIGHT = RGBColor(148, 163, 184)  # Light Slate #94A3B8

COLOR_BLUE_ROYAL = RGBColor(0, 102, 255)    # Vibrant Royal Blue #0066FF
COLOR_BLUE_DARK = RGBColor(24, 76, 148)     # Navy Blue #184C94
COLOR_BLUE_LIGHT = RGBColor(235, 244, 255)  # Soft Blue Fill #EBF4FF
COLOR_SLATE_DARK = RGBColor(58, 73, 91)     # Slate #3A495B
COLOR_BORDER_LIGHT = RGBColor(203, 213, 225)# Border #CBD5E1

COLOR_RED_ACCENT = RGBColor(239, 68, 68)    # Red #EF4444
COLOR_RED_BG = RGBColor(254, 242, 242)      # Soft Red #FEF2F2
COLOR_GREEN_ACCENT = RGBColor(16, 185, 129) # Green #10B981
COLOR_GREEN_BG = RGBColor(240, 253, 244)    # Soft Green #F0FDF4
COLOR_PURPLE_BG = RGBColor(245, 243, 255)   # Soft Purple #F5F3FF
COLOR_ORANGE_BG = RGBColor(255, 247, 237)   # Soft Orange #FFF7ED

FONT_TITLE = "Segoe UI"
FONT_BODY = "Segoe UI"

WORKSPACE_DIR = r"c:\Users\manasi s\Downloads\cyber_threat_id_code_main"
ASSETS_DIR = os.path.join(WORKSPACE_DIR, "presentation_assets")

IMG_BIT_EMBLEM = os.path.join(ASSETS_DIR, "bit_college_emblem.jpg")
IMG_GLOBE = os.path.join(ASSETS_DIR, "cyber_network_globe.jpg")
IMG_LOCK_CHAIN = os.path.join(ASSETS_DIR, "cyber_lock_chain.jpg")
IMG_OBJECTIVES = os.path.join(ASSETS_DIR, "cyber_objectives_icon.jpg")

DECOR_STANDARD = os.path.join(ASSETS_DIR, "decor_standard.png")
DECOR_DIVIDER = os.path.join(ASSETS_DIR, "decor_divider.png")
DECOR_CONCLUSION = os.path.join(ASSETS_DIR, "decor_conclusion.png")

OUTPUT_PRIMARY = os.path.join(WORKSPACE_DIR, "Cyber_Threat_Intelligence_Presentation.pptx")
OUTPUT_ALT = os.path.join(WORKSPACE_DIR, "Cyber_Threat_Identification_System.pptx")

# ─── HELPER UTILITIES ───
def set_white_background(slide):
    background = slide.background
    fill = background.fill
    fill.solid()
    fill.fore_color.rgb = COLOR_WHITE

def add_decor(slide, decor_path):
    if os.path.exists(decor_path):
        slide.shapes.add_picture(decor_path, Inches(0), Inches(0), Inches(13.333), Inches(7.5))

def add_header(slide, title, subtitle=None):
    title_box = slide.shapes.add_textbox(Inches(1.2), Inches(0.65), Inches(11.0), Inches(0.7))
    tf = title_box.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_top = tf.margin_right = tf.margin_bottom = 0
    p = tf.paragraphs[0]
    p.text = title
    p.font.name = FONT_TITLE
    p.font.size = Pt(30)
    p.font.bold = True
    p.font.color.rgb = COLOR_TEXT_MAIN
    
    if subtitle:
        sub_box = slide.shapes.add_textbox(Inches(1.2), Inches(1.28), Inches(11.0), Inches(0.35))
        tf_sub = sub_box.text_frame
        tf_sub.word_wrap = True
        tf_sub.margin_left = tf_sub.margin_top = tf_sub.margin_right = tf_sub.margin_bottom = 0
        p_sub = tf_sub.paragraphs[0]
        p_sub.text = subtitle
        p_sub.font.name = FONT_BODY
        p_sub.font.size = Pt(13)
        p_sub.font.color.rgb = COLOR_TEXT_MUTED

def add_card(slide, left, top, width, height, bg_color=COLOR_WHITE, border_color=COLOR_BORDER_LIGHT, radius_shape=MSO_SHAPE.ROUNDED_RECTANGLE):
    card = slide.shapes.add_shape(radius_shape, left, top, width, height)
    card.fill.solid()
    card.fill.fore_color.rgb = bg_color
    if border_color:
        card.line.color.rgb = border_color
        card.line.width = Pt(1.2)
    else:
        card.line.fill.background()
    return card

# ─── INITIALIZE PRESENTATION ───
prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
blank_layout = prs.slide_layouts[6]

# ==============================================================================
# SLIDE 1: TITLE SLIDE (Bangalore Institute of Technology / MCA / Cyber Threat System)
# ==============================================================================
s1 = prs.slides.add_slide(blank_layout)
set_white_background(s1)

# College Emblem on Top Left
if os.path.exists(IMG_BIT_EMBLEM):
    s1.shapes.add_picture(IMG_BIT_EMBLEM, Inches(0.8), Inches(0.4), width=Inches(1.6), height=Inches(1.6))

# Top College Header
tb_inst = s1.shapes.add_textbox(Inches(2.5), Inches(0.42), Inches(10.0), Inches(1.5))
tf_inst = tb_inst.text_frame
tf_inst.word_wrap = True

p_c1 = tf_inst.paragraphs[0]
p_c1.text = "Bangalore Institute of Technology"
p_c1.font.name = FONT_TITLE
p_c1.font.size = Pt(24)
p_c1.font.bold = True
p_c1.font.color.rgb = COLOR_TEXT_MAIN
p_c1.alignment = PP_ALIGN.CENTER

p_c2 = tf_inst.add_paragraph()
p_c2.text = "(An Autonomous Institution under VTU, Belagavi & Recognized by AICTE, New Delhi)"
p_c2.font.name = FONT_BODY
p_c2.font.size = Pt(11)
p_c2.font.color.rgb = COLOR_TEXT_MUTED
p_c2.alignment = PP_ALIGN.CENTER
p_c2.space_before = Pt(3)

p_c3 = tf_inst.add_paragraph()
p_c3.text = "Department of MCA"
p_c3.font.name = FONT_TITLE
p_c3.font.size = Pt(16)
p_c3.font.bold = True
p_c3.font.color.rgb = COLOR_TEXT_MAIN
p_c3.alignment = PP_ALIGN.CENTER
p_c3.space_before = Pt(5)

# Center Project Title
tb_proj = s1.shapes.add_textbox(Inches(1.2), Inches(2.35), Inches(11.0), Inches(1.4))
tf_proj = tb_proj.text_frame
tf_proj.word_wrap = True

p_p1 = tf_proj.paragraphs[0]
p_p1.text = "Cyber Threat Identification System"
p_p1.font.name = FONT_TITLE
p_p1.font.size = Pt(32)
p_p1.font.bold = True
p_p1.font.color.rgb = COLOR_TEXT_MAIN
p_p1.alignment = PP_ALIGN.CENTER

p_p2 = tf_proj.add_paragraph()
p_p2.text = "Real-Time Network Telemetry, Automated Threat Detection & SOC Incident Management"
p_p2.font.name = FONT_BODY
p_p2.font.size = Pt(14)
p_p2.font.bold = True
p_p2.font.color.rgb = COLOR_BLUE_ROYAL
p_p2.alignment = PP_ALIGN.CENTER
p_p2.space_before = Pt(8)

# Bottom Left: 3D Isometric Cyber Network Globe Graphic
if os.path.exists(IMG_GLOBE):
    s1.shapes.add_picture(IMG_GLOBE, Inches(1.1), Inches(3.85), width=Inches(4.6), height=Inches(3.3))

# Bottom Right: Presenter & Guide Details
tb_pres = s1.shapes.add_textbox(Inches(7.8), Inches(4.5), Inches(4.8), Inches(2.2))
tf_pres = tb_pres.text_frame
tf_pres.word_wrap = True

p_pr1 = tf_pres.paragraphs[0]
p_pr1.text = "Presented by: Manoj . M"
p_pr1.font.name = FONT_TITLE
p_pr1.font.size = Pt(15)
p_pr1.font.bold = True
p_pr1.font.color.rgb = COLOR_TEXT_MAIN

p_pr2 = tf_pres.add_paragraph()
p_pr2.text = "Department: MCA"
p_pr2.font.name = FONT_TITLE
p_pr2.font.size = Pt(14)
p_pr2.font.bold = True
p_pr2.font.color.rgb = COLOR_TEXT_MAIN
p_pr2.space_before = Pt(6)

p_pr3 = tf_pres.add_paragraph()
p_pr3.text = "Guide Name: Sandarsh Gowda M M"
p_pr3.font.name = FONT_TITLE
p_pr3.font.size = Pt(14)
p_pr3.font.bold = True
p_pr3.font.color.rgb = COLOR_TEXT_MAIN
p_pr3.space_before = Pt(6)

# ==============================================================================
# SLIDE 2: INTRODUCTION (Imitating Slide 2 of Reference PDF)
# ==============================================================================
s2 = prs.slides.add_slide(blank_layout)
set_white_background(s2)
add_decor(s2, DECOR_STANDARD)
add_header(s2, "Introduction")

tb_intro = s2.shapes.add_textbox(Inches(1.2), Inches(1.85), Inches(10.2), Inches(5.0))
tf_intro = tb_intro.text_frame
tf_intro.word_wrap = True

intro_paragraphs = [
    [("The modern digital enterprise relies on interconnected ", False),
     ("cloud infrastructure, web servers, endpoint microservices, and high-speed enterprise networks.", True)],
    
    [("Managing network cybersecurity is increasingly critical because cyber threats are ", False),
     ("high-velocity, stealthy, multifaceted, and continuously evolving.", True)],
    
    [("Traditional security monitoring tools manage ", False),
     ("packet inspection, firewall logs, alert feeds, and incident ticketing separately in disconnected silos.", True)],
    
    [("This fragmentation makes it difficult to handle ", False),
     ("rapidly spreading malware, coordinated DDoS attacks, zero-day exploits, and incident containment.", True)],
    
    [("The proposed system provides a centralized web platform using ", False),
     ("real-time network telemetry, automated MITRE ATT&CK taxonomy classification, multi-tier alerting, and collaborative SOC triage.", True)]
]

for idx, p_runs in enumerate(intro_paragraphs):
    p = tf_intro.paragraphs[0] if idx == 0 else tf_intro.add_paragraph()
    p.space_after = Pt(16)
    for txt, is_bold in p_runs:
        run = p.add_run()
        run.text = txt
        run.font.name = FONT_BODY
        run.font.size = Pt(14.5)
        run.font.bold = is_bold
        run.font.color.rgb = COLOR_TEXT_MAIN if is_bold else COLOR_TEXT_MUTED

# ==============================================================================
# SLIDE 3: PROBLEM STATEMENT (Imitating Slide 3 of Reference PDF)
# ==============================================================================
s3 = prs.slides.add_slide(blank_layout)
set_white_background(s3)
add_decor(s3, DECOR_STANDARD)
add_header(s3, "Problem Statement")

tb_prob = s3.shapes.add_textbox(Inches(1.2), Inches(1.8), Inches(6.8), Inches(5.2))
tf_prob = tb_prob.text_frame
tf_prob.word_wrap = True

problems = [
    ("Demand & Threat Evolution: ", "Surge in diverse cyber attacks including ransomware, phishing, malware, SQL injection, and DDoS overwhelms static signature filters."),
    ("SOC Alert Fatigue: ", "Security analysts are inundated with thousands of unprioritized daily alerts with high false-positive rates, leading to delayed triage of critical incidents."),
    ("Fragmented Network Telemetry: ", "Disconnected packet captures, firewall syslogs, and endpoint telemetry make chronological attack reconstruction tedious and slow."),
    ("Disjointed Incident Lifecycle: ", "Demand, detection, and mitigation workflows are separated, making quick coordination difficult. A simple web-based interface is needed to support security analysts.")
]

for idx, (p_title, p_desc) in enumerate(problems):
    p = tf_prob.paragraphs[0] if idx == 0 else tf_prob.add_paragraph()
    p.space_after = Pt(15)
    r1 = p.add_run()
    r1.text = p_title
    r1.font.name = FONT_BODY
    r1.font.size = Pt(13.5)
    r1.font.bold = True
    r1.font.color.rgb = COLOR_TEXT_MAIN
    
    r2 = p.add_run()
    r2.text = p_desc
    r2.font.name = FONT_BODY
    r2.font.size = Pt(13)
    r2.font.color.rgb = COLOR_TEXT_MUTED

# Right Side: Vertical Security Chains & Lock Graphic
if os.path.exists(IMG_LOCK_CHAIN):
    s3.shapes.add_picture(IMG_LOCK_CHAIN, Inches(8.3), Inches(1.2), width=Inches(4.3), height=Inches(5.7))

# ==============================================================================
# SLIDE 4: OBJECTIVES (Imitating Slide 4 of Reference PDF)
# ==============================================================================
s4 = prs.slides.add_slide(blank_layout)
set_white_background(s4)
add_decor(s4, DECOR_STANDARD)
add_header(s4, "Objectives")

# Left Side: Circular Gear & Security Shield Graphic
if os.path.exists(IMG_OBJECTIVES):
    s4.shapes.add_picture(IMG_OBJECTIVES, Inches(1.2), Inches(1.8), width=Inches(4.4), height=Inches(4.4))

# Right Side: Numbered Objectives
tb_obj = s4.shapes.add_textbox(Inches(6.0), Inches(2.0), Inches(6.5), Inches(4.5))
tf_obj = tb_obj.text_frame
tf_obj.word_wrap = True

objectives_list = [
    "1. Real-Time Threat Identification",
    "2. Automated MITRE ATT&CK Mapping",
    "3. Deep Packet & Network Telemetry Forensics",
    "4. Centralized SOC Incident Lifecycle Management"
]

for idx, obj_txt in enumerate(objectives_list):
    p = tf_obj.paragraphs[0] if idx == 0 else tf_obj.add_paragraph()
    p.space_after = Pt(24)
    r = p.add_run()
    r.text = obj_txt
    r.font.name = FONT_TITLE
    r.font.size = Pt(18)
    r.font.bold = True
    r.font.color.rgb = COLOR_TEXT_MAIN

# ==============================================================================
# SLIDE 5: SYSTEM REQUIREMENTS (Basic Softwares Only - As Explicitly Requested)
# ==============================================================================
s5 = prs.slides.add_slide(blank_layout)
set_white_background(s5)
add_decor(s5, DECOR_STANDARD)
add_header(s5, "System Requirements", "Basic hardware and software specifications for system deployment")

col_w = Inches(5.1)
col_h = Inches(4.7)

# Left Card: Software Requirements (Basic Only)
card_sw = add_card(s5, Inches(1.2), Inches(1.85), col_w, col_h, bg_color=COLOR_BLUE_LIGHT, border_color=COLOR_BLUE_ROYAL)
tb_sw_hdr = s5.shapes.add_textbox(Inches(1.5), Inches(2.0), col_w - Inches(0.6), Inches(0.45))
tf_sw_hdr = tb_sw_hdr.text_frame
p = tf_sw_hdr.paragraphs[0]
p.text = "SOFTWARE REQUIREMENTS"
p.font.name = FONT_TITLE
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = COLOR_BLUE_DARK

tb_sw = s5.shapes.add_textbox(Inches(1.5), Inches(2.55), col_w - Inches(0.6), Inches(3.8))
tf_sw = tb_sw.text_frame
tf_sw.word_wrap = True

sw_items = [
    ("Operating System: ", "Windows 10 / 11 or Linux (Ubuntu)"),
    ("Coding Language: ", "Python 3.10+ / JavaScript"),
    ("Web Browser: ", "Google Chrome, Firefox, or MS Edge"),
    ("Code Editor / IDE: ", "Visual Studio Code (VS Code)"),
    ("Database: ", "MySQL Server 8.0"),
    ("Runtime Environment: ", "Node.js (LTS Version)")
]

for idx, (label, val) in enumerate(sw_items):
    p = tf_sw.paragraphs[0] if idx == 0 else tf_sw.add_paragraph()
    p.space_after = Pt(12)
    r1 = p.add_run()
    r1.text = "• " + label
    r1.font.name = FONT_BODY
    r1.font.size = Pt(13)
    r1.font.bold = True
    r1.font.color.rgb = COLOR_TEXT_MAIN
    
    r2 = p.add_run()
    r2.text = val
    r2.font.name = FONT_BODY
    r2.font.size = Pt(12.5)
    r2.font.color.rgb = COLOR_TEXT_MUTED

# Right Card: Hardware Requirements
card_hw = add_card(s5, Inches(6.8), Inches(1.85), col_w, col_h, bg_color=RGBColor(248, 250, 252), border_color=COLOR_BORDER_LIGHT)
tb_hw_hdr = s5.shapes.add_textbox(Inches(7.1), Inches(2.0), col_w - Inches(0.6), Inches(0.45))
tf_hw_hdr = tb_hw_hdr.text_frame
p = tf_hw_hdr.paragraphs[0]
p.text = "HARDWARE REQUIREMENTS"
p.font.name = FONT_TITLE
p.font.size = Pt(15)
p.font.bold = True
p.font.color.rgb = COLOR_SLATE_DARK

tb_hw = s5.shapes.add_textbox(Inches(7.1), Inches(2.55), col_w - Inches(0.6), Inches(3.8))
tf_hw = tb_hw.text_frame
tf_hw.word_wrap = True

hw_items = [
    ("Processor: ", "Intel Core i5 / AMD Ryzen 5 or higher"),
    ("System Memory (RAM): ", "8 GB minimum (16 GB recommended)"),
    ("Hard Disk / Storage: ", "256 GB SSD or higher"),
    ("Network Interface: ", "Standard Ethernet / Wi-Fi Broadband"),
    ("Display Resolution: ", "1920 × 1080 (Full HD recommended)")
]

for idx, (label, val) in enumerate(hw_items):
    p = tf_hw.paragraphs[0] if idx == 0 else tf_hw.add_paragraph()
    p.space_after = Pt(14)
    r1 = p.add_run()
    r1.text = "✔ " + label
    r1.font.name = FONT_BODY
    r1.font.size = Pt(13)
    r1.font.bold = True
    r1.font.color.rgb = COLOR_TEXT_MAIN
    
    r2 = p.add_run()
    r2.text = val
    r2.font.name = FONT_BODY
    r2.font.size = Pt(12.5)
    r2.font.color.rgb = COLOR_TEXT_MUTED

# ==============================================================================
# SLIDE 6: EXISTING SYSTEM (Imitating Slide 5 of Reference PDF)
# ==============================================================================
s6 = prs.slides.add_slide(blank_layout)
set_white_background(s6)

# Top Blue Rounded Banner Header
banner = add_card(s6, Inches(1.8), Inches(0.4), Inches(9.7), Inches(0.7), bg_color=COLOR_BLUE_DARK, border_color=None)
tb_b = s6.shapes.add_textbox(Inches(1.8), Inches(0.45), Inches(9.7), Inches(0.6))
tf_b = tb_b.text_frame
p = tf_b.paragraphs[0]
p.text = "EXISTING CYBER THREAT DETECTION SYSTEM"
p.font.name = FONT_TITLE
p.font.size = Pt(18)
p.font.bold = True
p.font.color.rgb = COLOR_WHITE
p.alignment = PP_ALIGN.CENTER

# Main Flowchart Steps (Vertical Stack on Left/Center)
flow_steps = [
    ("Historical & Raw Network Logs", ["• Source & Destination IP Dumps", "• Unparsed Packet Streams"], COLOR_BLUE_LIGHT, COLOR_BLUE_ROYAL),
    ("Manual Rule-Based Inspection", ["• Snort & Static Firewall Rules", "• Manual Log Analysis & Excel"], RGBColor(240, 249, 255), COLOR_BLUE_ROYAL),
    ("Disconnected Security Silos", ["• Disparate Alert Feeds", "• Static Thresholds & False Alarms"], COLOR_GREEN_BG, COLOR_GREEN_ACCENT),
    ("Manual Incident Handoffs", ["• Spreadsheet / Paper Ticketing", "• Delayed Analyst Escalation"], COLOR_ORANGE_BG, RGBColor(245, 158, 11)),
    ("Delayed Defense & Breaches", ["• Prolonged Adversary Dwell Time", "• Data Exfiltration Risks"], COLOR_PURPLE_BG, RGBColor(168, 85, 247))
]

box_w = Inches(4.5)
box_h = Inches(0.85)
start_x = Inches(2.2)
start_y = Inches(1.4)
gap_y = Inches(1.15)

for i, (title_step, bullets, bg_c, border_c) in enumerate(flow_steps):
    curr_y = start_y + i * gap_y
    # Box
    card_step = add_card(s6, start_x, curr_y, box_w, box_h, bg_color=bg_c, border_color=border_c)
    tb_s = s6.shapes.add_textbox(start_x + Inches(0.15), curr_y + Inches(0.08), box_w - Inches(0.3), box_h - Inches(0.16))
    tf_s = tb_s.text_frame
    tf_s.word_wrap = True
    p0 = tf_s.paragraphs[0]
    p0.text = title_step
    p0.font.name = FONT_TITLE
    p0.font.size = Pt(12.5)
    p0.font.bold = True
    p0.font.color.rgb = COLOR_TEXT_MAIN
    
    for b in bullets:
        pb = tf_s.add_paragraph()
        pb.text = b
        pb.font.name = FONT_BODY
        pb.font.size = Pt(10)
        pb.font.color.rgb = COLOR_TEXT_MUTED
    
    # Down arrow between boxes
    if i < len(flow_steps) - 1:
        arrow = s6.shapes.add_shape(MSO_SHAPE.DOWN_ARROW, start_x + box_w / 2 - Inches(0.12), curr_y + box_h + Inches(0.04), Inches(0.24), Inches(0.2))
        arrow.fill.solid()
        arrow.fill.fore_color.rgb = COLOR_BLUE_ROYAL
        arrow.line.fill.background()

# Right Side: External Threats Warning Box
card_ext = add_card(s6, Inches(7.5), Inches(2.4), Inches(4.4), Inches(2.0), bg_color=COLOR_RED_BG, border_color=COLOR_RED_ACCENT)
tb_ext = s6.shapes.add_textbox(Inches(7.65), Inches(2.55), Inches(4.1), Inches(1.7))
tf_ext = tb_ext.text_frame
tf_ext.word_wrap = True

pe0 = tf_ext.paragraphs[0]
pe0.text = "⚡ External Threats & Zero-Days"
pe0.font.name = FONT_TITLE
pe0.font.size = Pt(14)
pe0.font.bold = True
pe0.font.color.rgb = COLOR_RED_ACCENT
pe0.alignment = PP_ALIGN.CENTER
pe0.space_after = Pt(8)

pe1 = tf_ext.add_paragraph()
pe1.text = "• Polymorphic Malware & Ransomware\n• Automated Botnets & DDoS Floods\n• Phishing & Credential Stuffing"
pe1.font.name = FONT_BODY
pe1.font.size = Pt(11)
pe1.font.color.rgb = COLOR_TEXT_MUTED
pe1.alignment = PP_ALIGN.CENTER

# Red dashed disconnected indicator pointing to the flow
tb_disc = s6.shapes.add_textbox(Inches(7.2), Inches(4.7), Inches(4.8), Inches(0.8))
tf_disc = tb_disc.text_frame
p_disc = tf_disc.paragraphs[0]
p_disc.text = "❌ Not continuously integrated\nCauses high false positives & alert fatigue"
p_disc.font.name = FONT_BODY
p_disc.font.size = Pt(11.5)
p_disc.font.bold = True
p_disc.font.color.rgb = COLOR_RED_ACCENT
p_disc.alignment = PP_ALIGN.CENTER

# ==============================================================================
# SLIDE 7: PROPOSED SYSTEM ARCHITECTURE (Imitating Slide 6 of Reference PDF)
# ==============================================================================
s7 = prs.slides.add_slide(blank_layout)
set_white_background(s7)

# Left Side Vertical Title
tb_prop_title = s7.shapes.add_textbox(Inches(0.4), Inches(2.6), Inches(2.0), Inches(2.0))
tf_pt = tb_prop_title.text_frame
p = tf_pt.paragraphs[0]
p.text = "Proposed\nSystem"
p.font.name = FONT_TITLE
p.font.size = Pt(26)
p.font.bold = True
p.font.color.rgb = COLOR_TEXT_MAIN

# Top Header Banner
banner_p = add_card(s7, Inches(2.5), Inches(0.4), Inches(10.2), Inches(0.65), bg_color=COLOR_BLUE_DARK, border_color=None)
tb_bp = s7.shapes.add_textbox(Inches(2.5), Inches(0.45), Inches(10.2), Inches(0.55))
tf_bp = tb_bp.text_frame
p = tf_bp.paragraphs[0]
p.text = "AI-DRIVEN CYBER THREAT IDENTIFICATION & INTELLIGENCE"
p.font.name = FONT_TITLE
p.font.size = Pt(17)
p.font.bold = True
p.font.color.rgb = COLOR_WHITE
p.alignment = PP_ALIGN.CENTER

# Layer 1: USER INTERFACE LAYER (SOC PORTAL)
card_l1 = add_card(s7, Inches(2.5), Inches(1.2), Inches(10.2), Inches(1.4), bg_color=COLOR_WHITE, border_color=COLOR_BLUE_ROYAL)
# Sub-box 1: Dashboard
sb1 = add_card(s7, Inches(2.65), Inches(1.3), Inches(4.8), Inches(1.2), bg_color=COLOR_BLUE_LIGHT, border_color=COLOR_BORDER_LIGHT)
tb_sb1 = s7.shapes.add_textbox(Inches(2.75), Inches(1.35), Inches(4.6), Inches(1.1))
tf_sb1 = tb_sb1.text_frame
p0 = tf_sb1.paragraphs[0]
p0.text = "🖥️ Web Dashboard (SOC Portal)"
p0.font.bold = True
p0.font.size = Pt(11.5)
p0.font.color.rgb = COLOR_BLUE_DARK
p1 = tf_sb1.add_paragraph()
p1.text = "• Live Threat Feeds  • Severity Breakdown\n• MITRE ATT&CK Matrix  • Telemetry Timeline"
p1.font.size = Pt(9.5)
p1.font.color.rgb = COLOR_TEXT_MUTED

# Sub-box 2: Incident Hub
sb2 = add_card(s7, Inches(7.75), Inches(1.3), Inches(4.8), Inches(1.2), bg_color=COLOR_BLUE_LIGHT, border_color=COLOR_BORDER_LIGHT)
tb_sb2 = s7.shapes.add_textbox(Inches(7.85), Inches(1.35), Inches(4.6), Inches(1.1))
tf_sb2 = tb_sb2.text_frame
p0 = tf_sb2.paragraphs[0]
p0.text = "🛡️ SOC Incident Hub & Ticketing"
p0.font.bold = True
p0.font.size = Pt(11.5)
p0.font.color.rgb = COLOR_BLUE_DARK
p1 = tf_sb2.add_paragraph()
p1.text = "• Real-Time Alerts  • Status Triage (Open/Resolved)\n• Feedback Loop  • Role-Based Access Control"
p1.font.size = Pt(9.5)
p1.font.color.rgb = COLOR_TEXT_MUTED

# Layer 2: BACKEND SERVER LAYER
card_l2 = add_card(s7, Inches(2.5), Inches(2.75), Inches(10.2), Inches(0.55), bg_color=RGBColor(241, 245, 249), border_color=COLOR_SLATE_DARK)
tb_l2 = s7.shapes.add_textbox(Inches(2.5), Inches(2.8), Inches(10.2), Inches(0.45))
tf_l2 = tb_l2.text_frame
p = tf_l2.paragraphs[0]
p.text = "⚡ API SERVER & TELEMETRY INGESTION (Request Handling • Token Auth • Packet Ingestion)"
p.font.name = FONT_TITLE
p.font.size = Pt(11)
p.font.bold = True
p.font.color.rgb = COLOR_SLATE_DARK
p.alignment = PP_ALIGN.CENTER

# Layer 3: CORE DETECTION & ANALYTICS ENGINE
card_l3 = add_card(s7, Inches(2.5), Inches(3.45), Inches(10.2), Inches(1.35), bg_color=RGBColor(240, 253, 250), border_color=RGBColor(13, 148, 136))
tb_l3_title = s7.shapes.add_textbox(Inches(2.5), Inches(3.5), Inches(10.2), Inches(0.3))
p = tb_l3_title.text_frame.paragraphs[0]
p.text = "CORE DETECTION & CLASSIFICATION ENGINE"
p.font.bold = True
p.font.size = Pt(11)
p.font.color.rgb = RGBColor(13, 148, 136)
p.alignment = PP_ALIGN.CENTER

# 3 Agent/Module boxes inside Layer 3
m_w = Inches(3.1)
m_h = Inches(0.85)
modules_l3 = [
    ("Classifier Agent", "Multi-Vector Detection (Malware, DDoS, Phishing)"),
    ("Telemetry Inspector", "Packet Parser (IPs, Ports, SHA-256 Hash)"),
    ("Anomaly Predictor", "3-Tier Classification (Malicious/Suspicious)")
]
for idx, (m_title, m_desc) in enumerate(modules_l3):
    mx = Inches(2.65) + idx * (m_w + Inches(0.35))
    card_m = add_card(s7, mx, Inches(3.85), m_w, m_h, bg_color=COLOR_WHITE, border_color=RGBColor(204, 251, 241))
    tb_m = s7.shapes.add_textbox(mx + Inches(0.1), Inches(3.9), m_w - Inches(0.2), m_h - Inches(0.1))
    tf_m = tb_m.text_frame
    p0 = tf_m.paragraphs[0]
    p0.text = m_title
    p0.font.bold = True
    p0.font.size = Pt(10.5)
    p0.font.color.rgb = COLOR_TEXT_MAIN
    p1 = tf_m.add_paragraph()
    p1.text = m_desc
    p1.font.size = Pt(8.5)
    p1.font.color.rgb = COLOR_TEXT_MUTED

# Layer 4: DATA STORAGE LAYER
card_l4_1 = add_card(s7, Inches(2.5), Inches(4.95), Inches(4.9), Inches(1.1), bg_color=COLOR_BLUE_LIGHT, border_color=COLOR_BORDER_LIGHT)
tb_d1 = s7.shapes.add_textbox(Inches(2.6), Inches(5.0), Inches(4.7), Inches(1.0))
tf_d1 = tb_d1.text_frame
p0 = tf_d1.paragraphs[0]
p0.text = "💾 Internal Network Telemetry"
p0.font.bold = True
p0.font.size = Pt(11)
p0.font.color.rgb = COLOR_BLUE_DARK
p1 = tf_d1.add_paragraph()
p1.text = "• Ingested Packet Logs  • Active Threat Records\n• MySQL Relational DB  • Issue Feedback Database"
p1.font.size = Pt(9)
p1.font.color.rgb = COLOR_TEXT_MUTED

card_l4_2 = add_card(s7, Inches(7.8), Inches(4.95), Inches(4.9), Inches(1.1), bg_color=RGBColor(254, 243, 199), border_color=RGBColor(245, 158, 11))
tb_d2 = s7.shapes.add_textbox(Inches(7.9), Inches(5.0), Inches(4.7), Inches(1.0))
tf_d2 = tb_d2.text_frame
p0 = tf_d2.paragraphs[0]
p0.text = "🌐 External Threat Intelligence"
p0.font.bold = True
p0.font.size = Pt(11)
p0.font.color.rgb = RGBColor(180, 83, 9)
p1 = tf_d2.add_paragraph()
p1.text = "• MITRE ATT&CK Matrix Standards\n• Signature Hashes & Protocol Anomaly Rules"
p1.font.size = Pt(9)
p1.font.color.rgb = COLOR_TEXT_MUTED

# Layer 5: FINAL OUTPUTS (Bottom row)
card_o1 = add_card(s7, Inches(2.5), Inches(6.2), Inches(4.9), Inches(0.85), bg_color=COLOR_GREEN_BG, border_color=COLOR_GREEN_ACCENT)
tb_o1 = s7.shapes.add_textbox(Inches(2.6), Inches(6.25), Inches(4.7), Inches(0.75))
tf_o1 = tb_o1.text_frame
p0 = tf_o1.paragraphs[0]
p0.text = "📊 Live SOC Dashboard Visual Output"
p0.font.bold = True
p0.font.size = Pt(11)
p0.font.color.rgb = COLOR_GREEN_ACCENT
p1 = tf_o1.add_paragraph()
p1.text = "Filtered threat records, attack charts & forensic metrics"
p1.font.size = Pt(9)
p1.font.color.rgb = COLOR_TEXT_MUTED

card_o2 = add_card(s7, Inches(7.8), Inches(6.2), Inches(4.9), Inches(0.85), bg_color=COLOR_RED_BG, border_color=COLOR_RED_ACCENT)
tb_o2 = s7.shapes.add_textbox(Inches(7.9), Inches(6.25), Inches(4.7), Inches(0.75))
tf_o2 = tb_o2.text_frame
p0 = tf_o2.paragraphs[0]
p0.text = "🚨 Automated High-Priority Security Alerts"
p0.font.bold = True
p0.font.size = Pt(11)
p0.font.color.rgb = COLOR_RED_ACCENT
p1 = tf_o2.add_paragraph()
p1.text = "Critical dispatch notifications & false-positive triage"
p1.font.size = Pt(9)
p1.font.color.rgb = COLOR_TEXT_MUTED

# ==============================================================================
# SLIDE 8: LITERATURE SURVEY (SECTION DIVIDER - Imitating Slide 7 of Reference PDF)
# ==============================================================================
s8 = prs.slides.add_slide(blank_layout)
set_white_background(s8)
add_decor(s8, DECOR_DIVIDER)

tb_div = s8.shapes.add_textbox(Inches(1.4), Inches(3.1), Inches(8.5), Inches(1.5))
tf_div = tb_div.text_frame
p = tf_div.paragraphs[0]
p.text = "Literature survey"
p.font.name = FONT_TITLE
p.font.size = Pt(46)
p.font.bold = True
p.font.color.rgb = COLOR_TEXT_MAIN

# ==============================================================================
# SLIDE 9: LITERATURE SURVEY - PART 1 (Papers 1 to 4 - Imitating Slide 8 of Reference PDF)
# ==============================================================================
s9 = prs.slides.add_slide(blank_layout)
set_white_background(s9)
add_header(s9, "Literature Survey", "Review of key research publications in network intrusion detection and threat intelligence (Part 1)")

table_shape9 = s9.shapes.add_table(5, 4, Inches(0.8), Inches(1.7), Inches(11.733), Inches(5.1))
tbl9 = table_shape9.table

# Set Column Widths (matching reference)
tbl9.columns[0].width = Inches(0.8)   # No.
tbl9.columns[1].width = Inches(2.2)   # Author & Year
tbl9.columns[2].width = Inches(3.6)   # Paper / Topic
tbl9.columns[3].width = Inches(5.133) # Research Gap → Project

headers = ["No.", "Author & Year", "Paper / Topic", "Research Gap → Project"]
for col_idx, h_text in enumerate(headers):
    cell = tbl9.cell(0, col_idx)
    cell.fill.solid()
    cell.fill.fore_color.rgb = RGBColor(241, 245, 249)
    p = cell.text_frame.paragraphs[0]
    p.text = h_text
    p.font.name = FONT_TITLE
    p.font.size = Pt(12)
    p.font.bold = True
    p.font.color.rgb = COLOR_TEXT_MAIN

papers_part1 = [
    ("1", "Bhamare et al. (2020)", "Supervised Machine Learning for Intrusion Detection",
     "Focuses strictly on offline model benchmarks. Our project adds live packet telemetry ingestion, real-time alert triage, and an interactive SOC web dashboard."),
    
    ("2", "Sarhan et al. (2021)", "Standardized Threat Feeds using Deep Learning",
     "Limited to raw signature classification; lacks role-based analyst workflows and ticket management. Our project embeds collaborative issue reporting and false-positive tracking."),
    
    ("3", "Al-Daweri et al. (2022)", "Deep Learning for Network Intrusion Detection",
     "High computational latency and black-box nature makes fast SOC triage difficult. Our project pairs anomaly detection with explainable MITRE ATT&CK tactics."),
    
    ("4", "Moussaileb et al. (2023)", "Automated Cyber Threat Intelligence Sharing",
     "Theoretical review without an operational web architecture. Our project delivers a full-stack, real-time web portal with persistent MySQL telemetry storage.")
]

for row_idx, data_row in enumerate(papers_part1, start=1):
    for col_idx, text_val in enumerate(data_row):
        cell = tbl9.cell(row_idx, col_idx)
        cell.fill.solid()
        cell.fill.fore_color.rgb = COLOR_WHITE if row_idx % 2 != 0 else RGBColor(248, 250, 252)
        cell.text_frame.word_wrap = True
        p = cell.text_frame.paragraphs[0]
        p.text = text_val
        p.font.name = FONT_BODY
        p.font.size = Pt(11 if col_idx != 3 else 10.5)
        p.font.color.rgb = COLOR_TEXT_MAIN if col_idx < 2 else COLOR_TEXT_MUTED
        if col_idx == 1:
            p.font.bold = True

# ==============================================================================
# SLIDE 10: LITERATURE SURVEY - PART 2 (Papers 5 to 8 - Imitating Slide 9 of Reference PDF)
# ==============================================================================
s10 = prs.slides.add_slide(blank_layout)
set_white_background(s10)
add_header(s10, "Literature Survey", "Review of key research publications in network intrusion detection and threat intelligence (Part 2)")

table_shape10 = s10.shapes.add_table(5, 4, Inches(0.8), Inches(1.7), Inches(11.733), Inches(5.1))
tbl10 = table_shape10.table

tbl10.columns[0].width = Inches(0.8)   # No.
tbl10.columns[1].width = Inches(2.2)   # Author & Year
tbl10.columns[2].width = Inches(3.6)   # Paper / Topic
tbl10.columns[3].width = Inches(5.133) # Research Gap → Project

for col_idx, h_text in enumerate(headers):
    cell = tbl10.cell(0, col_idx)
    cell.fill.solid()
    cell.fill.fore_color.rgb = RGBColor(241, 245, 249)
    p = cell.text_frame.paragraphs[0]
    p.text = h_text
    p.font.name = FONT_TITLE
    p.font.size = Pt(12)
    p.font.bold = True
    p.font.color.rgb = COLOR_TEXT_MAIN

papers_part2 = [
    ("5", "Ferrag et al. (2023)", "Cyber Threat Hunting in Enterprise Networks",
     "Does not address SOC alert fatigue or incident lifecycle workflows. Our project introduces a 4-tier alert dispatching system and analyst feedback loops for continuous hardening."),
    
    ("6", "Ahmed et al. (2024)", "Real-Time Network Packet Forensics & Hash Matching",
     "Focuses solely on packet header filtering; lacks analyst ticket feedback. Our project connects payload hashing directly to interactive dashboard cards and ticket tracking."),
    
    ("7", "Kumar et al. (2024)", "Incident Response & Governance in Cloud SOCs",
     "Proposes conceptual policy guidelines without functional database schemas. Our project implements authenticated analyst/admin roles with tamper-evident audit logging."),
    
    ("8", "Al-Hawawreh et al. (2025)", "Intelligent Threat Detection & Telemetry Fusion",
     "Demonstrated purely on synthetic benchmark datasets. Our project applies telemetry inspection, live status updating, and collaborative mitigation to enterprise networks.")
]

for row_idx, data_row in enumerate(papers_part2, start=1):
    for col_idx, text_val in enumerate(data_row):
        cell = tbl10.cell(row_idx, col_idx)
        cell.fill.solid()
        cell.fill.fore_color.rgb = COLOR_WHITE if row_idx % 2 != 0 else RGBColor(248, 250, 252)
        cell.text_frame.word_wrap = True
        p = cell.text_frame.paragraphs[0]
        p.text = text_val
        p.font.name = FONT_BODY
        p.font.size = Pt(11 if col_idx != 3 else 10.5)
        p.font.color.rgb = COLOR_TEXT_MAIN if col_idx < 2 else COLOR_TEXT_MUTED
        if col_idx == 1:
            p.font.bold = True

# ==============================================================================
# SLIDE 11: CONCLUSION (Imitating Slide 10 of Reference PDF)
# ==============================================================================
s11 = prs.slides.add_slide(blank_layout)
set_white_background(s11)
add_decor(s11, DECOR_CONCLUSION)

# Conclusion Title (White on Blue Sweeping Background)
tb_c_title = s11.shapes.add_textbox(Inches(1.2), Inches(1.8), Inches(6.5), Inches(0.8))
tf_ct = tb_c_title.text_frame
p = tf_ct.paragraphs[0]
p.text = "Conclusion"
p.font.name = FONT_TITLE
p.font.size = Pt(40)
p.font.bold = True
p.font.color.rgb = COLOR_WHITE

# Conclusion Body Text (White on Blue Background)
tb_c_body = s11.shapes.add_textbox(Inches(1.2), Inches(2.7), Inches(6.6), Inches(4.2))
tf_cb = tb_c_body.text_frame
tf_cb.word_wrap = True

p1 = tf_cb.paragraphs[0]
p1.text = "The proposed project provides an integrated, real-time security intelligence solution for enterprise cyber defense. It combines network telemetry inspection, automated MITRE ATT&CK taxonomy classification, multi-tier severity alerting, and SOC incident management in a single system."
p1.font.name = FONT_BODY
p1.font.size = Pt(14)
p1.font.color.rgb = COLOR_WHITE
p1.space_after = Pt(16)

p2 = tf_cb.add_paragraph()
p2.text = "This unified platform significantly improves analyst decision-making, accelerates threat mitigation, eliminates alert silos, and maintains continuously hardening defense rules through collaborative feedback loops."
p2.font.name = FONT_BODY
p2.font.size = Pt(14)
p2.font.color.rgb = COLOR_WHITE

# ─── SAVE PRESENTATION ───
for out_path in [OUTPUT_PRIMARY, OUTPUT_ALT]:
    try:
        prs.save(out_path)
        print(f"Successfully generated PPT at: {out_path}")
    except Exception as e:
        print(f"Could not save to {out_path}: {e}")
