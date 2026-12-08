import base64
import os
import subprocess
import sys
from pathlib import Path
import pymupdf

ROOT_DIR = Path(__file__).resolve().parents[3]
BRAND_DIR = ROOT_DIR / "apps" / "web" / "public" / "brand"
DOCS_DIR = ROOT_DIR / "apps" / "web" / "private" / "docs"
SCRATCH_DIR = Path(os.environ.get("TEMP", str(DOCS_DIR))) / "presenxa_manual_build"
SCRATCH_DIR.mkdir(parents=True, exist_ok=True)
DOCS_DIR.mkdir(parents=True, exist_ok=True)

HOTEL_LOGO_PATH = BRAND_DIR / "logo.png"
hotel_logo_b64 = base64.b64encode(HOTEL_LOGO_PATH.read_bytes()).decode("ascii")

PRESENXA_ICON_SVG = """
<svg viewBox="350 350 1300 1300" xmlns="http://www.w3.org/2000/svg" class="presenxa-mark">
  <path fill="currentColor" d="M1436.48,1517.06c-76.94,70.48-177.28,118.62-284.09,118.63l-311.01.03c-104.55.01-202.65-50.56-279.15-116.85l142.14-141.86c46.4,52.14,102.69,92.89,173.62,93.24l215.25,1.06c81.45.4,147.41-30.92,200.31-95.69l142.92,141.44Z"/>
  <path fill="currentColor" d="M1101.01,530.6h-215.06c-72.35.02-129.49,33.74-178.48,91.35l-143.12-145.9c85.51-69.72,182.16-111.39,289.67-111.49l279.03-.27c111.46-.11,212.98,38.9,302.17,112.19l-144.88,144.04c-53.98-61.08-113.84-89.92-189.32-89.92Z"/>
  <path fill="currentColor" d="M612.01,1281.16l-142.58,143.33c-59.36-76.24-107.1-158.46-109.85-254.65-3.37-118.06-4.19-233.4.78-351.02,4-94.62,50.17-175.78,108.61-248.22l146.64,143.32c-55.58,45.55-90.78,97.95-90.84,168.9l-.2,247.32c8.57,60.64,35.33,103.41,87.44,151.01Z"/>
  <path fill="currentColor" d="M1385.84,1285.76c44.08-48.59,86.96-92.31,89.42-156.39,3.15-82.23,2.57-164.06,1.28-246.88-1.07-68.89-38.21-122.43-91.08-169.98l142.89-142.31c59.79,73.72,108.94,159.71,112.02,258.33,3.56,113.95,3.97,225.38-.23,339.32-3.61,97.77-52.65,184.6-111.34,256.96l-142.95-139.06Z"/>
  <circle fill="#a3e635" cx="999.79" cy="997.55" r="105.49"/>
</svg>
"""

PRESENXA_WORDMARK_SVG = """
<svg viewBox="195 1130 1615 280" xmlns="http://www.w3.org/2000/svg" class="presenxa-wordmark">
  <path fill="currentColor" d="M199.11,1383.78v-233.44c0-8.52,6.91-15.44,15.44-15.44h93.78c2.57,0,5.87.09,9.91.28,4.04.18,7.77.58,11.2,1.19,15.29,2.33,27.93,7.4,37.9,15.23,9.97,7.83,17.37,17.71,22.21,29.64,4.83,11.93,7.25,25.18,7.25,39.74s-2.45,27.62-7.34,39.55c-4.9,11.93-12.33,21.81-22.3,29.64-9.97,7.83-22.55,12.91-37.72,15.23-3.43.49-7.19.86-11.29,1.1-4.1.25-7.37.37-9.82.37h-49.54c-8.52,0-15.44,6.91-15.44,15.44v61.45c0,8.52-6.91,15.44-15.44,15.44h-13.37c-8.52,0-15.44-6.91-15.44-15.44ZM243.34,1250.16c0,8.52,6.91,15.44,15.44,15.44h47.7c2.45,0,5.2-.12,8.26-.37,3.06-.24,5.87-.73,8.44-1.47,7.34-1.84,13.12-5.08,17.34-9.73,4.22-4.65,7.22-9.91,8.99-15.79,1.77-5.87,2.66-11.62,2.66-17.25s-.89-11.41-2.66-17.34c-1.77-5.93-4.77-11.22-8.99-15.88-4.22-4.65-10-7.89-17.34-9.73-2.57-.73-5.39-1.19-8.44-1.38-3.06-.18-5.81-.28-8.26-.28h-47.7c-8.52,0-15.44,6.91-15.44,15.44v58.33Z"/>
  <path fill="currentColor" d="M433.49,1382.02v-163.85c0-9.49,7.7-17.19,17.19-17.19h4.72c9.49,0,17.19,7.7,17.19,17.19v24.49c0,2.13-2.71,3.05-4.01,1.36h0c-.48-.62-.6-1.46-.32-2.19,2.39-6.14,5.52-11.77,9.37-16.89,4.1-5.44,9.02-9.94,14.78-13.49,4.89-3.3,10.31-5.9,16.24-7.8,5.93-1.9,12.02-3.06,18.26-3.49.06,0,.12,0,.19-.01,9.78-.65,17.98,7.37,17.98,17.18v5.93c0,9.33-7.44,16.86-16.77,17.17-1.15.04-2.32.11-3.51.2-7.65.61-14.53,2.75-20.65,6.42-6.12,3.3-11.1,7.53-14.96,12.66-3.85,5.14-6.7,10.98-8.54,17.53-1.84,6.55-2.75,13.61-2.75,21.2v83.58c0,9.49-7.7,17.19-17.19,17.19h-10.04c-9.49,0-17.19-7.7-17.19-17.19Z"/>
  <path fill="currentColor" d="M666.41,1404.72c-20.07,0-37.69-4.35-52.86-13.03-15.17-8.69-27.01-20.74-35.52-36.16-8.51-15.42-12.76-33.16-12.76-53.23,0-21.66,4.16-40.47,12.48-56.44,8.32-15.97,19.88-28.36,34.69-37.17,14.8-8.81,31.94-13.22,51.39-13.22,20.56,0,38.02,4.8,52.4,14.41,14.38,9.61,25.05,23.16,32.03,40.66,5.88,14.74,8.67,31.7,8.38,50.87-.09,6.07-4.99,10.98-11.07,10.98h-22.23c-6.11,0-11.06-4.95-11.06-11.06v-5.1c-.12-21.54-3.92-37.26-11.38-47.17-7.47-9.91-19.21-14.87-35.24-14.87-18.11,0-31.57,5.6-40.38,16.79-8.81,11.2-13.22,27.56-13.22,49.1,0,20.07,4.41,35.61,13.22,46.62,8.81,11.01,21.66,16.52,38.54,16.52,10.89,0,20.28-2.42,28.17-7.25,5.68-3.48,10.43-8.09,14.24-13.82,2.74-4.12,7.77-6.06,12.5-4.63l22.56,6.82c6.92,2.09,10,10.16,6.26,16.34-7.25,11.97-16.84,21.69-28.77,29.15-15.85,9.91-33.31,14.87-52.4,14.87ZM598.13,1301.34v-11.29c0-6.11,4.95-11.06,11.06-11.06h114.26c6.11,0,11.06,4.95,11.06,11.06v11.29c0,6.11-4.95,11.06-11.06,11.06h-114.26c-6.11,0-11.06-4.95-11.06-11.06Z"/>
  <path fill="currentColor" d="M873.81,1404.72c-24.47,0-44.36-5.51-59.65-16.52-6.79-4.89-12.4-10.66-16.82-17.3-8.69-13.06-.48-30.77,15.03-33.16l2.51-.39c8.61-1.33,17.07,2.68,21.77,10.01,2.62,4.09,6.02,7.61,10.19,10.56,7.95,5.63,17.99,8.44,30.1,8.44,10.65,0,18.87-2.11,24.69-6.33,5.81-4.22,8.72-10,8.72-17.34,0-4.53-1.07-8.17-3.21-10.92-2.14-2.75-6.82-5.41-14.04-7.98-7.22-2.57-18.29-5.81-33.22-9.73-16.64-4.4-29.86-9.15-39.65-14.22-9.79-5.08-16.83-11.1-21.11-18.08-4.28-6.98-6.42-15.42-6.42-25.33,0-12.36,3.24-23.13,9.73-32.3,6.48-9.18,15.54-16.24,27.16-21.2,11.62-4.96,25.33-7.43,41.11-7.43s29.09,2.39,41.02,7.16c11.93,4.77,21.57,11.56,28.91,20.37.21.25.42.5.62.76,10.34,12.81,3,32.04-13.2,34.94l-1.58.28c-8.69,1.55-17.2-2.52-22.12-9.85-1.78-2.66-4.04-5-6.76-7.04-6.55-4.89-15.27-7.65-26.16-8.26-10.4-.61-18.78.95-25.15,4.68-6.36,3.73-9.54,8.96-9.54,15.69,0,3.79,1.28,7.04,3.85,9.73,2.57,2.69,7.74,5.39,15.51,8.08,7.77,2.69,19.36,6,34.78,9.91,15.79,4.04,28.42,8.66,37.9,13.86,9.48,5.2,16.34,11.41,20.56,18.63,4.22,7.22,6.33,15.97,6.33,26.25,0,19.95-7.25,35.61-21.75,46.99-14.5,11.38-34.54,17.07-60.11,17.07Z"/>
  <path fill="currentColor" d="M1086.17,1404.72c-20.07,0-37.69-4.35-52.86-13.03-15.17-8.69-27.01-20.74-35.52-36.16-8.51-15.42-12.76-33.16-12.76-53.23,0-21.66,4.16-40.47,12.48-56.44,8.32-15.97,19.88-28.36,34.69-37.17,14.8-8.81,31.94-13.22,51.39-13.22,20.56,0,38.02,4.8,52.4,14.41,14.38,9.61,25.05,23.16,32.03,40.66,5.88,14.75,8.67,31.72,8.38,50.91-.09,6.05-4.97,10.94-11.02,10.94h-22.31c-6.08,0-11.01-4.93-11.01-11.01v-5.14c-.12-21.54-3.92-37.26-11.38-47.17-7.47-9.91-19.21-14.87-35.24-14.87-18.11,0-31.57,5.6-40.38,16.79-8.81,11.2-13.22,27.56-13.22,49.1,0,20.07,4.41,35.61,13.22,46.62,8.81,11.01,21.66,16.52,38.54,16.52,10.89,0,20.28-2.42,28.17-7.25,5.69-3.49,10.45-8.1,14.26-13.85,2.72-4.1,7.74-6.04,12.45-4.61l22.64,6.85c6.89,2.08,9.96,10.12,6.24,16.28-7.25,11.99-16.85,21.72-28.8,29.19-15.85,9.91-33.31,14.87-52.4,14.87ZM1017.89,1301.38v-11.38c0-6.08,4.93-11.01,11.01-11.01h114.35c6.08,0,11.01,4.93,11.01,11.01v11.38c0,6.08-4.93,11.01-11.01,11.01h-114.35c-6.08,0-11.01-4.93-11.01-11.01Z"/>
  <path fill="currentColor" d="M1211.16,1394.01v-187.81c0-2.88,2.33-5.21,5.21-5.21h29.05c2.88,0,5.21,2.33,5.21,5.21v54.05c0,1.23,1,2.23,2.23,2.23h.86c1.23,0,2.23,1,2.23,2.23v129.3c0,2.88-2.33,5.21-5.21,5.21h-34.37c-2.88,0-5.21-2.33-5.21-5.21ZM1353.85,1399.21c-2.88,0-5.21-2.33-5.21-5.21v-90.24c0-6.24-.43-13.15-1.28-20.74-.86-7.59-2.85-14.9-5.96-21.93-3.12-7.04-7.77-12.82-13.95-17.35-6.18-4.53-14.53-6.79-25.05-6.79-5.63,0-11.2.92-16.7,2.75-5.51,1.84-10.49,4.99-14.96,9.45-4.47,4.47-8.05,10.59-10.74,18.36-2.12,6.11-3.4,13.55-3.85,22.34-.19,3.6-3.93,5.89-7.24,4.48l-15.97-6.81c-1.95-.83-3.23-2.76-3.17-4.88.42-15.5,3.68-29.63,9.77-42.38,6.55-13.7,16.18-24.62,28.91-32.76,12.72-8.14,28.39-12.21,46.99-12.21,14.68,0,26.8,2.45,36.34,7.34,9.54,4.9,17.13,11.14,22.76,18.72,5.63,7.59,9.79,15.66,12.48,24.23,2.69,8.57,4.43,16.67,5.23,24.32.79,7.65,1.19,13.86,1.19,18.63v105.47c0,2.88-2.33,5.21-5.21,5.21h-34.37Z"/>
  <path fill="#a3e635" d="M1431.15,1382.58l56.02-77.43c2.66-3.67,2.65-8.63,0-12.3l-54.52-75.23c-5.02-6.93-.07-16.64,8.49-16.64h26.14c3.41,0,6.61,1.66,8.57,4.45l32.82,46.6c4.2,5.96,13.04,5.92,17.19-.07l32.19-46.47c1.96-2.83,5.18-4.51,8.62-4.51h26.09c8.56,0,13.52,9.71,8.49,16.64l-54.51,75.21c-2.66,3.68-2.66,8.65,0,12.32l56.28,77.41c5.04,6.93.09,16.65-8.48,16.65h-26.07c-3.43,0-6.64-1.68-8.6-4.49l-34.01-48.76c-4.16-5.97-12.99-5.99-17.18-.03l-34.33,48.82c-1.96,2.79-5.16,4.45-8.58,4.45h-26.15c-8.56,0-13.51-9.7-8.5-16.63Z"/>
  <path fill="currentColor" d="M1692.6,1404.72c-14.32,0-26.43-2.72-36.34-8.17-9.91-5.44-17.41-12.69-22.48-21.75-5.08-9.05-7.62-19.03-7.62-29.92,0-9.54,1.59-18.14,4.77-25.79,3.18-7.65,8.08-14.25,14.68-19.82,6.61-5.57,15.17-10.12,25.7-13.67,7.95-2.57,17.28-4.89,27.99-6.97,10.71-2.08,22.33-4.01,34.87-5.78,8.5-1.2,17.26-2.47,26.29-3.82,2.7-.4,3.97,3.22,1.6,4.57l-.7.4c-1.6.91-3.59-.21-3.67-2.05-.48-11.63-3.51-20.36-9.11-26.18-6.24-6.48-16.77-9.73-31.57-9.73-8.93,0-17.56,2.08-25.88,6.24-7.7,3.85-13.24,10.26-16.65,19.23-.47,1.24-1.79,1.93-3.06,1.53l-35.76-11.22c-1.3-.41-2.05-1.81-1.63-3.1,5.06-15.67,14.15-28.34,27.26-38.02,13.77-10.16,32.33-15.23,55.71-15.23,17.62,0,33.13,2.88,46.53,8.63,13.4,5.75,23.34,15.17,29.83,28.27,3.55,6.97,5.69,14.1,6.42,21.38.73,7.28,1.1,15.21,1.1,23.77v119.23c0,1.36-1.1,2.46-2.46,2.46h-33.8c-1.36,0-2.46-1.1-2.46-2.46v-34.17c0-2.24,2.76-3.32,4.28-1.67l.85.93c.76.83.87,2.08.26,3.03-8.7,13.49-18.79,23.44-30.27,29.85-11.93,6.67-26.83,10-44.69,10ZM1701.41,1369.48c10.03,0,18.6-1.77,25.7-5.32,7.1-3.55,12.76-7.89,16.98-13.03,4.22-5.14,7.07-9.97,8.53-14.5,2.32-5.63,3.64-12.08,3.95-19.36.24-5.65.38-10.47.44-14.47.02-1.63,1.6-2.78,3.16-2.31h0c2.52.75,2.26,4.39-.33,4.8-8.83,1.4-16.68,2.67-23.55,3.81-9.54,1.59-17.74,3.09-24.6,4.5-6.85,1.41-12.91,2.97-18.17,4.68-5.14,1.84-9.48,3.98-13.03,6.42-3.55,2.45-6.27,5.26-8.17,8.44-1.9,3.18-2.85,6.91-2.85,11.2,0,4.9,1.22,9.21,3.67,12.94,2.45,3.73,6.02,6.7,10.74,8.9,4.71,2.2,10.55,3.3,17.53,3.3Z"/>
</svg>
"""


def page_header():
    return f"""
    <header class="page-header">
      <div class="header-brand">
        <span class="header-icon">{PRESENXA_ICON_SVG}</span>
        <span class="header-wordmark">{PRESENXA_WORDMARK_SVG}</span>
      </div>
      <div class="header-meta">Control de asistencia por QR, NFC y DNI · Hotel Italia</div>
    </header>
    """


def page_footer(page_num: int):
    return f"""
    <footer class="page-footer">
      <div class="footer-left">Presenxa &nbsp;|&nbsp; Guía de usuario v3.1 &nbsp;|&nbsp; Noviembre 2026</div>
      <div class="footer-badge">{page_num}</div>
    </footer>
    """


def section_banner(num: str, category: str, title: str, subtitle: str, badges: list[str], anchor_id: str = ""):
    badge_html = ""
    for b in badges:
        cls = "role-pill-dark" if b in ("Admin", "Super Admin") else (
            "role-pill-blue" if b in ("Supervisor", "Tablet") else (
                "role-pill-lime" if b == "Colaborador" else "role-pill-light"
            )
        )
        badge_html += f'<span class="role-pill {cls}">{b}</span>'
    id_attr = f'id="{anchor_id}"' if anchor_id else ""
    return f"""
    <div class="sec-header" {id_attr}>
      <div class="sec-header-top">
        <div class="sec-title-group">
          <div class="sec-num">{num}</div>
          <div class="sec-titles">
            <div class="sec-cat">{category}</div>
            <h2 class="sec-h2">{title}</h2>
          </div>
        </div>
        <div class="sec-badges">{badge_html}</div>
      </div>
      <p class="sec-lead">{subtitle}</p>
    </div>
    """


HTML_CONTENT = f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Presenxa — Guía de usuario (Edición Definitiva v3.1)</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Poppins:ital,wght@0,300;0,400;0,500;0,600;0,700;0,800;1,400&display=swap" rel="stylesheet">
<style>
  @page {{
    size: A4 portrait;
    margin: 0;
  }}
  * {{
    box-sizing: border-box;
    margin: 0;
    padding: 0;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }}
  html, body {{
    width: 210mm;
    font-family: 'Poppins', system-ui, -apple-system, sans-serif;
    color: #102a43;
    background: #ffffff;
    font-size: 9pt;
    line-height: 1.42;
  }}
  a {{
    color: inherit;
    text-decoration: none;
  }}
  .presenxa-mark {{
    width: 100%;
    height: 100%;
    display: block;
  }}
  .presenxa-wordmark {{
    height: 100%;
    width: auto;
    display: block;
  }}
  .page {{
    width: 210mm;
    height: 297mm;
    position: relative;
    padding: 13mm 16mm 16mm 16mm;
    page-break-after: always;
    break-after: page;
    overflow: hidden;
    background: #ffffff;
    display: flex;
    flex-direction: column;
  }}
  .page:last-child {{
    page-break-after: auto;
    break-after: auto;
  }}
  .page-body {{
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 8.5px;
  }}

  /* HEADER & FOOTER */
  .page-header {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-bottom: 6px;
    margin-bottom: 8px;
    border-bottom: 1px solid #dce4ec;
    flex-shrink: 0;
  }}
  .header-brand {{
    display: flex;
    align-items: center;
    gap: 7px;
  }}
  .header-icon {{
    width: 19px;
    height: 19px;
    color: #102a43;
    display: inline-flex;
    flex-shrink: 0;
  }}
  .header-icon svg {{
    width: 100%;
    height: 100%;
  }}
  .header-wordmark {{
    height: 11.5px;
    color: #102a43;
    display: inline-flex;
    align-items: center;
  }}
  .header-wordmark svg {{
    height: 100%;
    width: auto;
    display: block;
  }}
  .header-meta {{
    font-size: 7.5pt;
    color: #627d98;
    font-weight: 400;
  }}
  .page-footer {{
    position: absolute;
    bottom: 10mm;
    left: 16mm;
    right: 16mm;
    padding-top: 6px;
    border-top: 1px solid #dce4ec;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }}
  .footer-left {{
    font-size: 7.5pt;
    color: #627d98;
  }}
  .footer-badge {{
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #a3e635;
    color: #102a43;
    font-weight: 700;
    font-size: 8pt;
    display: flex;
    align-items: center;
    justify-content: center;
  }}

  /* COVER PAGE */
  .page-cover {{
    background: #102a43;
    color: #ffffff;
    padding: 18mm 18mm 14mm 18mm;
    justify-content: space-between;
  }}
  .cover-top-bar {{
    position: absolute;
    top: 0;
    left: 0;
    width: 40mm;
    height: 3.5mm;
    background: #a3e635;
  }}
  .cover-radar {{
    position: absolute;
    right: -48mm;
    top: 32mm;
    width: 190mm;
    height: 190mm;
    pointer-events: none;
    opacity: 0.95;
  }}
  .cover-header {{
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    position: relative;
    z-index: 2;
  }}
  .cover-presenxa {{
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
  }}
  .cover-presenxa-icon {{
    width: 52px;
    height: 52px;
    color: #ffffff;
  }}
  .cover-presenxa-icon svg {{
    width: 100%;
    height: 100%;
    display: block;
  }}
  .cover-presenxa-wordmark {{
    height: 30px;
    color: #ffffff;
  }}
  .cover-presenxa-wordmark svg {{
    height: 100%;
    width: auto;
    display: block;
  }}
  .cover-hotel-box {{
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 5px;
  }}
  .cover-hotel-tag {{
    font-size: 7.5pt;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: #a3e635;
    text-transform: uppercase;
  }}
  .cover-hotel-card {{
    background: #ffffff;
    border-radius: 12px;
    padding: 8px 12px;
    width: 96px;
    height: 112px;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 12px 28px rgba(0,0,0,0.28);
  }}
  .cover-hotel-card img {{
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
  }}
  .cover-hero {{
    position: relative;
    z-index: 2;
    margin-top: 18mm;
    margin-bottom: auto;
    max-width: 124mm;
  }}
  .cover-edition {{
    font-size: 8.5pt;
    font-weight: 700;
    color: #a3e635;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    margin-bottom: 10px;
  }}
  .cover-title {{
    font-size: 46pt;
    font-weight: 700;
    line-height: 0.98;
    letter-spacing: -0.03em;
    color: #ffffff;
    margin-bottom: 14px;
  }}
  .cover-title .dot {{
    color: #a3e635;
  }}
  .cover-subtitle {{
    font-size: 11pt;
    font-weight: 300;
    color: #bcccdc;
    line-height: 1.48;
    margin-bottom: 14px;
  }}
  .cover-highlights {{
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }}
  .cover-chip {{
    background: rgba(163, 230, 53, 0.12);
    border: 1px solid rgba(163, 230, 53, 0.35);
    color: #d9f99d;
    font-size: 7.5pt;
    font-weight: 600;
    padding: 3.5px 9px;
    border-radius: 999px;
  }}
  .cover-cards {{
    position: relative;
    z-index: 2;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 10px;
    margin-bottom: 10mm;
  }}
  .cover-card {{
    background: #17385a;
    border: 1px solid #2a4f75;
    border-radius: 12px;
    padding: 13px 13px 14px 13px;
  }}
  .cover-card-bar {{
    width: 18px;
    height: 3.5px;
    border-radius: 2px;
    background: #a3e635;
    margin-bottom: 8px;
  }}
  .cover-card-title {{
    font-size: 9.5pt;
    font-weight: 700;
    color: #ffffff;
    margin-bottom: 2px;
  }}
  .cover-card-role {{
    font-size: 6.8pt;
    font-weight: 700;
    color: #a3e635;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    margin-bottom: 6px;
  }}
  .cover-card-desc {{
    font-size: 7.8pt;
    color: #cbd5e1;
    line-height: 1.38;
  }}
  .cover-bottom {{
    position: relative;
    z-index: 2;
    border-top: 1px solid #243b53;
    padding-top: 8px;
    font-size: 7.8pt;
    color: #829ab1;
    display: flex;
    justify-content: space-between;
  }}

  /* SECTION BANNERS */
  .sec-header {{
    padding-bottom: 6px;
    border-bottom: 1px solid #dce4ec;
  }}
  .sec-header-top {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }}
  .sec-title-group {{
    display: flex;
    align-items: center;
    gap: 10px;
  }}
  .sec-num {{
    width: 34px;
    height: 34px;
    border-radius: 9px;
    background: #a3e635;
    color: #102a43;
    font-weight: 700;
    font-size: 12.5pt;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }}
  .sec-cat {{
    font-size: 6.8pt;
    font-weight: 700;
    letter-spacing: 0.12em;
    color: #4d7c0f;
    text-transform: uppercase;
    line-height: 1.1;
  }}
  .sec-h2 {{
    font-size: 16pt;
    font-weight: 700;
    color: #102a43;
    letter-spacing: -0.02em;
    line-height: 1.15;
  }}
  .sec-badges {{
    display: flex;
    gap: 5px;
    flex-shrink: 0;
  }}
  .role-pill {{
    padding: 2.5px 9px;
    border-radius: 999px;
    font-size: 7pt;
    font-weight: 700;
  }}
  .role-pill-dark {{
    background: #102a43;
    color: #ffffff;
  }}
  .role-pill-blue {{
    background: #1d4ed8;
    color: #ffffff;
  }}
  .role-pill-lime {{
    background: #a3e635;
    color: #102a43;
  }}
  .role-pill-light {{
    background: #f0f4f8;
    color: #102a43;
    border: 1px solid #cbd5e1;
  }}
  .sec-lead {{
    font-size: 8.4pt;
    color: #486581;
    margin-top: 4px;
    font-weight: 400;
  }}

  /* SUBHEADINGS */
  .subhead {{
    display: flex;
    align-items: center;
    gap: 7px;
    font-size: 10pt;
    font-weight: 700;
    color: #102a43;
    margin-top: 2px;
  }}
  .subhead::before {{
    content: "";
    display: inline-block;
    width: 3.5px;
    height: 14px;
    border-radius: 2px;
    background: #a3e635;
  }}

  /* GRIDS & CARDS */
  .grid-2 {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }}
  .grid-3 {{
    display: grid;
    grid-template-columns: 1fr 1fr 1fr;
    gap: 8px;
  }}
  .card {{
    background: #f4f7fa;
    border: 1px solid #dce4ec;
    border-radius: 9px;
    padding: 8.5px 11px;
  }}
  .card-white {{
    background: #ffffff;
    border: 1px solid #dce4ec;
    border-radius: 9px;
    padding: 8.5px 11px;
  }}
  .card-title {{
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 8.8pt;
    font-weight: 700;
    color: #102a43;
    margin-bottom: 4.5px;
  }}
  .card-title::before {{
    content: "";
    display: inline-block;
    width: 3px;
    height: 12px;
    border-radius: 2px;
    background: #a3e635;
    flex-shrink: 0;
  }}
  .card ul, .card-white ul {{
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: 3.2px;
  }}
  .card li, .card-white li {{
    position: relative;
    padding-left: 10px;
    font-size: 7.8pt;
    color: #243b53;
    line-height: 1.36;
  }}
  .card li::before, .card-white li::before {{
    content: "•";
    position: absolute;
    left: 0;
    top: 0;
    color: #65a30d;
    font-weight: 700;
  }}
  .card p, .card-white p {{
    font-size: 7.8pt;
    color: #243b53;
    line-height: 1.38;
  }}
  code {{
    font-family: 'Poppins', sans-serif;
    font-weight: 600;
    font-size: 7.4pt;
    background: #e2e8f0;
    color: #102a43;
    padding: 0.5px 4.5px;
    border-radius: 4px;
  }}

  /* CALLOUTS */
  .callout-lime {{
    background: #f7fee7;
    border: 1px solid #bef264;
    border-left: 4px solid #84cc16;
    border-radius: 8px;
    padding: 7.5px 11px;
  }}
  .callout-navy {{
    background: #f0f4f8;
    border: 1px solid #cbd5e1;
    border-left: 4px solid #102a43;
    border-radius: 8px;
    padding: 7.5px 11px;
  }}
  .callout-amber {{
    background: #fffbeb;
    border: 1px solid #fde68a;
    border-left: 4px solid #f59e0b;
    border-radius: 8px;
    padding: 7.5px 11px;
  }}
  .callout-title {{
    font-size: 8.3pt;
    font-weight: 700;
    color: #102a43;
    margin-bottom: 2px;
  }}
  .callout-text {{
    font-size: 7.7pt;
    color: #243b53;
    line-height: 1.36;
  }}

  /* TABLES */
  table.doc-table {{
    width: 100%;
    border-collapse: collapse;
    border-radius: 8px;
    overflow: hidden;
    border: 1px solid #dce4ec;
    font-size: 7.6pt;
  }}
  table.doc-table thead th {{
    background: #102a43;
    color: #ffffff;
    font-weight: 700;
    text-align: left;
    padding: 5.5px 8px;
    font-size: 7.5pt;
  }}
  table.doc-table tbody tr:nth-child(odd) {{
    background: #ffffff;
  }}
  table.doc-table tbody tr:nth-child(even) {{
    background: #f4f7fa;
  }}
  table.doc-table tbody td {{
    padding: 5px 8px;
    border-top: 1px solid #e2e8f0;
    color: #243b53;
    vertical-align: top;
    line-height: 1.34;
  }}
  .td-bold {{
    font-weight: 700;
    color: #102a43;
  }}
  .td-page {{
    font-weight: 700;
    color: #3f6212;
    white-space: nowrap;
    text-align: right;
  }}

  /* TOC STYLES */
  .toc-group {{
    margin-bottom: 5px;
  }}
  .toc-group-title {{
    font-size: 7.2pt;
    font-weight: 700;
    color: #4d7c0f;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding-bottom: 2px;
    border-bottom: 1.5px solid #a3e635;
    margin-bottom: 2px;
  }}
  .toc-row {{
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 3.2px 4px;
    border-bottom: 1px solid #edf2f7;
    font-size: 8.2pt;
  }}
  .toc-row:hover {{
    background: #f8fafc;
  }}
  .toc-left {{
    display: flex;
    align-items: center;
    gap: 10px;
  }}
  .toc-num {{
    font-weight: 700;
    color: #65a30d;
    width: 20px;
    font-size: 8pt;
  }}
  .toc-name {{
    font-weight: 500;
    color: #102a43;
  }}
  .toc-tag {{
    font-size: 6.5pt;
    font-weight: 700;
    padding: 1px 6px;
    border-radius: 999px;
    background: #ecfccb;
    color: #3f6212;
    margin-left: 6px;
  }}
  .toc-page {{
    font-weight: 700;
    color: #486581;
    font-size: 8pt;
  }}

  /* STEP LISTS */
  .step-list {{
    display: flex;
    flex-direction: column;
    gap: 4px;
  }}
  .step-item {{
    display: flex;
    align-items: flex-start;
    gap: 7px;
    font-size: 7.7pt;
    color: #243b53;
    line-height: 1.35;
  }}
  .step-circle {{
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #a3e635;
    color: #102a43;
    font-weight: 700;
    font-size: 7pt;
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
    margin-top: 1px;
  }}

  /* STATUS PILLS */
  .status-pill {{
    display: inline-block;
    padding: 1.5px 7px;
    border-radius: 999px;
    font-size: 7pt;
    font-weight: 700;
    margin-bottom: 3px;
  }}
  .st-presente {{ background: #dcfce7; color: #166534; }}
  .st-tarde {{ background: #fef3c7; color: #92400e; }}
  .st-ausente {{ background: #fee2e2; color: #991b1b; }}
  .st-abandono {{ background: #fecaca; color: #7f1d1d; }}
  .st-justificado {{ background: #dbeafe; color: #1e40af; }}
  .st-dni {{ background: #fef9c3; color: #854d0e; }}
  .st-pendiente {{ background: #e2e8f0; color: #334155; }}
  .st-feriado {{ background: #fce7f3; color: #9d174d; }}
  .st-he {{ background: #ede9fe; color: #5b21b6; }}
</style>
</head>
<body>

<!-- ==================== PAGE 1: PORTADA ==================== -->
<section class="page page-cover">
  <div class="cover-top-bar"></div>
  <svg class="cover-radar" viewBox="0 0 600 600" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="300" cy="300" r="280" stroke="#1e3a5f" stroke-width="1.2"/>
    <circle cx="300" cy="300" r="215" stroke="#1e3a5f" stroke-width="1.2"/>
    <circle cx="300" cy="300" r="150" stroke="#1e3a5f" stroke-width="1.2"/>
    <circle cx="300" cy="300" r="88" stroke="#2a4f75" stroke-width="1.5"/>
    <circle cx="300" cy="300" r="38" fill="#a3e635" fill-opacity="0.18"/>
    <circle cx="300" cy="300" r="16" fill="#a3e635"/>
  </svg>

  <div class="cover-header">
    <div class="cover-presenxa">
      <div class="cover-presenxa-icon">{PRESENXA_ICON_SVG}</div>
      <div class="cover-presenxa-wordmark">{PRESENXA_WORDMARK_SVG}</div>
    </div>
    <div class="cover-hotel-box">
      <div class="cover-hotel-tag">HECHA PARA HOTEL ITALIA</div>
      <div class="cover-hotel-card">
        <img src="data:image/png;base64,{hotel_logo_b64}" alt="Hotel Italia II" />
      </div>
    </div>
  </div>

  <div class="cover-hero">
    <div class="cover-edition">EDICIÓN DEFINITIVA v3.1 &nbsp;·&nbsp; NOVIEMBRE 2026</div>
    <h1 class="cover-title">Guía de<br>usuario<span class="dot">.</span></h1>
    <p class="cover-subtitle">
      Manual operativo completo de Hotel Italia: qué puede hacer cada rol en cada pantalla, gestión de turnos 24/7, apps PWA independientes, validación biométrica, planilla contable y solución de problemas paso a paso.
    </p>
    <div class="cover-highlights">
      <span class="cover-chip">Turnos Continuos, Partidos y Nocturnos 24/7</span>
      <span class="cover-chip">Kardex Vacacional</span>
      <span class="cover-chip">Pre-Planilla Contable Excel</span>
      <span class="cover-chip">PWA Presenxa &amp; Kiosk</span>
      <span class="cover-chip">Horas Extras &amp; Excepciones Masivas</span>
    </div>
  </div>

  <div>
    <div class="cover-cards">
      <div class="cover-card">
        <div class="cover-card-bar"></div>
        <div class="cover-card-title">Panel administrativo</div>
        <div class="cover-card-role">ADMIN · SUPERVISOR</div>
        <div class="cover-card-desc">Control en vivo del día, validación de DNI con foto, horas extras, kardex vacacional, horarios 24/7, reportes y auditoría.</div>
      </div>
      <div class="cover-card">
        <div class="cover-card-bar"></div>
        <div class="cover-card-title">Portal del colaborador</div>
        <div class="cover-card-role">COLABORADOR · PWA CELULAR</div>
        <div class="cover-card-desc">Credencial QR dinámica (30 s), estado de jornada en vivo, solicitud de permisos con sustento y descarga de constancias.</div>
      </div>
      <div class="cover-card">
        <div class="cover-card-bar"></div>
        <div class="cover-card-title">Kiosco de marcación</div>
        <div class="cover-card-role">TABLET · PWA KIOSK DEDICADA</div>
        <div class="cover-card-desc">App instalable en recepción (/kiosk) sin login: lectura en menos de 1 segundo por QR dinámico, llavero NFC o DNI con foto.</div>
      </div>
    </div>
    <div class="cover-bottom">
      <span>Presenxa &nbsp;|&nbsp; Control de asistencia por QR, NFC y DNI &nbsp;|&nbsp; Edición Hotel Italia v3.1</span>
      <span>Noviembre 2026</span>
    </div>
  </div>
</section>

<!-- ==================== PAGE 2: CONTENIDO ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    <div style="margin-bottom: 4px;">
      <h2 style="font-size: 20pt; font-weight: 700; color: #102a43; letter-spacing: -0.02em;">Contenido</h2>
      <p style="font-size: 8.2pt; color: #627d98;">Toca cualquier título para ir directo a esa sección del manual.</p>
    </div>

    <div class="toc-group">
      <div class="toc-group-title">EMPEZAR</div>
      <a class="toc-row" href="#sec-01"><div class="toc-left"><span class="toc-num">01</span><span class="toc-name">Qué es Presenxa y Mapa completo de funciones</span></div><span class="toc-page">3</span></a>
      <a class="toc-row" href="#sec-02"><div class="toc-left"><span class="toc-num">02</span><span class="toc-name">Ingresar al sistema y Gestión de contraseñas</span><span class="toc-tag">Actualizado</span></div><span class="toc-page">4</span></a>
      <a class="toc-row" href="#sec-03"><div class="toc-left"><span class="toc-num">03</span><span class="toc-name">Moverte por el panel, Manual PDF y Soporte WhatsApp</span><span class="toc-tag">Nuevo</span></div><span class="toc-page">4</span></a>
      <a class="toc-row" href="#sec-04"><div class="toc-left"><span class="toc-num">04</span><span class="toc-name">Matriz de Roles: Admin vs. Supervisor vs. Colaborador</span><span class="toc-tag">Detallado</span></div><span class="toc-page">5</span></a>
    </div>

    <div class="toc-group">
      <div class="toc-group-title">PANEL PRINCIPAL</div>
      <a class="toc-row" href="#sec-05"><div class="toc-left"><span class="toc-num">05</span><span class="toc-name">Command Center (Monitoreo en Tiempo Real)</span></div><span class="toc-page">6</span></a>
      <a class="toc-row" href="#sec-06"><div class="toc-left"><span class="toc-num">06</span><span class="toc-name">Asistencias &amp; Turnos: Control Diario, Validar DNI y Horas Extras</span><span class="toc-tag">Actualizado</span></div><span class="toc-page">7</span></a>
      <a class="toc-row" href="#sec-06b"><div class="toc-left"><span class="toc-num">06.B</span><span class="toc-name">Justificaciones, Certificados Oficiales, Tareas SOD/EOD y Ficha</span><span class="toc-tag">Nuevo</span></div><span class="toc-page">8</span></a>
      <a class="toc-row" href="#sec-07"><div class="toc-left"><span class="toc-num">07</span><span class="toc-name">Permisos, Ausencias y Kardex Vacacional</span><span class="toc-tag">Nuevo Kardex</span></div><span class="toc-page">9</span></a>
      <a class="toc-row" href="#sec-08"><div class="toc-left"><span class="toc-num">08</span><span class="toc-name">Colaboradores: Padrón, Credenciales QR/NFC y Reset de Clave</span></div><span class="toc-page">10</span></a>
      <a class="toc-row" href="#sec-08b"><div class="toc-left"><span class="toc-num">08.B</span><span class="toc-name">Acciones Masivas en Lote, Impresión PVC/A4 e Importación Excel</span><span class="toc-tag">Actualizado</span></div><span class="toc-page">11</span></a>
    </div>

    <div class="toc-group">
      <div class="toc-group-title">OPERACIONES</div>
      <a class="toc-row" href="#sec-09"><div class="toc-left"><span class="toc-num">09</span><span class="toc-name">Sedes &amp; Zonas Operativas</span></div><span class="toc-page">12</span></a>
      <a class="toc-row" href="#sec-10"><div class="toc-left"><span class="toc-num">10</span><span class="toc-name">Departamentos y Áreas del Hotel</span></div><span class="toc-page">12</span></a>
      <a class="toc-row" href="#sec-11"><div class="toc-left"><span class="toc-num">11</span><span class="toc-name">Horarios, Turnos Partidos, Nocturnos 24/7 y Matriz Semanal</span><span class="toc-tag">Hotelería 24/7</span></div><span class="toc-page">13</span></a>
      <a class="toc-row" href="#sec-12"><div class="toc-left"><span class="toc-num">12</span><span class="toc-name">Gestor de Feriados y Calendario Anual</span></div><span class="toc-page">14</span></a>
      <a class="toc-row" href="#sec-13"><div class="toc-left"><span class="toc-num">13</span><span class="toc-name">Red de Kiosks, Telemetría y Diagnóstico en Tiempo Real</span><span class="toc-tag">Actualizado</span></div><span class="toc-page">14</span></a>
      <a class="toc-row" href="#sec-14"><div class="toc-left"><span class="toc-num">14</span><span class="toc-name">Centro de Reportes, Pre-Planilla Contable Excel y Acta PDF</span><span class="toc-tag">Nueva Planilla</span></div><span class="toc-page">15</span></a>
      <a class="toc-row" href="#sec-15"><div class="toc-left"><span class="toc-num">15</span><span class="toc-name">Auditoría de Sistema (Trazabilidad Completa)</span></div><span class="toc-page">16</span></a>
      <a class="toc-row" href="#sec-16"><div class="toc-left"><span class="toc-num">16</span><span class="toc-name">Configuración Segura y Marca Blanca</span></div><span class="toc-page">16</span></a>
    </div>

    <div class="toc-group">
      <div class="toc-group-title">ENTORNOS DE MARCACIÓN Y AUTOSERVICIO</div>
      <a class="toc-row" href="#sec-17"><div class="toc-left"><span class="toc-num">17</span><span class="toc-name">Portal del Colaborador (PWA Móvil y Bandeja de Solicitudes)</span><span class="toc-tag">Actualizado</span></div><span class="toc-page">17</span></a>
      <a class="toc-row" href="#sec-18"><div class="toc-left"><span class="toc-num">18</span><span class="toc-name">Kiosco de Marcación (QR, NFC y DNI con Foto de Seguridad)</span></div><span class="toc-page">17</span></a>
    </div>

    <div class="toc-group">
      <div class="toc-group-title">GUÍAS PRÁCTICAS HOTEL ITALIA, TROUBLESHOOTING Y REFERENCIA</div>
      <a class="toc-row" href="#sec-19"><div class="toc-left"><span class="toc-num">19</span><span class="toc-name">Estados de asistencia, Tolerancias y Ciclo de 2 o 4 marcaciones</span></div><span class="toc-page">18</span></a>
      <a class="toc-row" href="#sec-20"><div class="toc-left"><span class="toc-num">20</span><span class="toc-name">Guías Paso a Paso: Casos Reales de Operación en Hotel Italia</span><span class="toc-tag">Nuevo</span></div><span class="toc-page">19</span></a>
      <a class="toc-row" href="#sec-21"><div class="toc-left"><span class="toc-num">21</span><span class="toc-name">Solución de Problemas Frecuentes (Troubleshooting Operativo)</span><span class="toc-tag">Nuevo</span></div><span class="toc-page">20</span></a>
      <a class="toc-row" href="#sec-22"><div class="toc-left"><span class="toc-num">22</span><span class="toc-name">Referencia Rápida (¿Qué necesito y a dónde voy?) y Alcance</span></div><span class="toc-page">21</span></a>
    </div>
  </div>
  {page_footer(2)}
</section>

<!-- ==================== PAGE 3: 01 QUÉ ES PRESENXA ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("01", "EMPEZAR", "Qué es Presenxa", "Consola integral de control de asistencia por QR dinámico, NFC y DNI diseñada para la operación continua 24/7 de Hotel Italia.", ["Todos"], "sec-01")}

    <p style="font-size: 8.1pt; color: #243b53; line-height: 1.45;">
      Presenxa conecta en tiempo real las tablets de recepción (<strong>Kioscos</strong>), los teléfonos de cada trabajador (<strong>Portal del Colaborador</strong>) y el escritorio de gestión (<strong>Panel Administrativo</strong>). Su flujo está diseñado para que en segundos puedas <strong>observar el estado del turno</strong>, <strong>resolver excepciones</strong> (como marcaciones manuales por DNI, tardanzas u horas extras) y <strong>generar reportes y pre-planillas contables</strong> listas para RR. HH. y Contabilidad.
    </p>

    <div class="subhead">Mapa completo de módulos y pantallas</div>

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 22%;">Módulo / Pantalla</th>
          <th style="width: 68%;">Qué puedes hacer en esta pantalla</th>
          <th style="width: 10%; text-align: right;">Página</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">Command Center</td>
          <td>Monitorear KPIs del día en vivo, flujo de marcaciones, alertas prioritarias con foto, cumplimiento por área del hotel y estado de la red de kioscos.</td>
          <td class="td-page">pág. 6</td>
        </tr>
        <tr>
          <td class="td-bold">Asistencias &amp; Turnos</td>
          <td>Revisar marcaciones por fecha, aprobar/rechazar DNI con foto, aprobar horas extras, justificar con certificado oficial, ajustar horas y ejecutar tareas SOD/EOD.</td>
          <td class="td-page">pág. 7–8</td>
        </tr>
        <tr>
          <td class="td-bold">Permisos &amp; Ausencias</td>
          <td>Gestionar vacaciones, descansos médicos y licencias; revisar sustentos, aprobar/rechazar y controlar saldos anuales en el <strong>Kardex Vacacional</strong>.</td>
          <td class="td-page">pág. 9</td>
        </tr>
        <tr>
          <td class="td-bold">Colaboradores</td>
          <td>Crear y editar personal, emitir credenciales QR/NFC, restablecer contraseñas, programar excepciones en lote, imprimir fotochecks PVC/A4 e importar/exportar Excel.</td>
          <td class="td-page">pág. 10–11</td>
        </tr>
        <tr>
          <td class="td-bold">Sedes &amp; Departamentos</td>
          <td>Administrar ubicaciones físicas y organizar las áreas operativas del hotel (Recepción, Housekeeping, Cocina, Mantenimiento, Seguridad, Administración).</td>
          <td class="td-page">pág. 12</td>
        </tr>
        <tr>
          <td class="td-bold">Horarios &amp; Matriz</td>
          <td>Configurar turnos continuos, partidos (4 marcaciones) y nocturnos (24/7 que cruzan medianoche), plantillas base y la <strong>Matriz Semanal de 7 días</strong>.</td>
          <td class="td-page">pág. 13</td>
        </tr>
        <tr>
          <td class="td-bold">Gestor de Feriados</td>
          <td>Registrar días no laborables en calendario anual para que el cierre automático nocturno (EOD) no penalice con faltas injustificadas.</td>
          <td class="td-page">pág. 14</td>
        </tr>
        <tr>
          <td class="td-bold">Red de Kiosks</td>
          <td>Vincular tablets por QR (Fast-Pair), monitorear IP/latencia/heartbeat en vivo, rotar claves API y ejecutar el Diagnóstico de Red en Tiempo Real.</td>
          <td class="td-page">pág. 14</td>
        </tr>
        <tr>
          <td class="td-bold">Centro de Reportes</td>
          <td>Analizar puntualidad y mapa de calor por área o colaborador individual; exportar <strong>Excel Ejecutivo</strong>, <strong>Tareo / Pre-Planilla Contable</strong>, <strong>Acta PDF</strong> y <strong>CSV</strong>.</td>
          <td class="td-page">pág. 15</td>
        </tr>
        <tr>
          <td class="td-bold">Auditoría de Sistema</td>
          <td>Inspeccionar el historial inmutable de cambios manuales, justificaciones, aprobaciones y cierres automáticos con comparativa antes/después.</td>
          <td class="td-page">pág. 16</td>
        </tr>
        <tr>
          <td class="td-bold">Configuración Segura</td>
          <td>Personalizar logotipo, RUC, pie de documentos, tolerancias de entrada, vigencia del QR dinámico, buffer offline y descargar este Manual Oficial.</td>
          <td class="td-page">pág. 16</td>
        </tr>
        <tr>
          <td class="td-bold">Portal &amp; Kiosco</td>
          <td>App móvil del colaborador (QR dinámico, estado de turno, solicitudes y constancias) y Tótem Kiosk de recepción (QR, NFC y DNI con foto).</td>
          <td class="td-page">pág. 17</td>
        </tr>
      </tbody>
    </table>

    <div class="callout-lime">
      <div class="callout-title">Novedades clave de la Edición v3.1</div>
      <div class="callout-text">
        Esta edición incorpora <strong>2 apps PWA independientes</strong> (<strong>Presenxa</strong> para Portal/Panel y <strong>Presenxa Kiosk</strong> instalable directo en <code>/kiosk</code> sin login), <strong>tarjetas móviles adaptativas</strong> en todas las tablas con soporte <em>safe-area</em>, <strong>filtros rápidos en tarjetas KPI</strong>, columna <strong>Incompletos</strong> en la Pre-Planilla Contable, <strong>alcance RBAC estricto por sede</strong> para Supervisores (que también registran asistencia) y revalidación automática de sesiones cada 5 minutos.
      </div>
    </div>
  </div>
  {page_footer(3)}
</section>

<!-- ==================== PAGE 4: 02 INGRESAR & 03 MOVERTE POR EL PANEL ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("02", "EMPEZAR", "Ingresar al sistema y Contraseñas", "Acceso único con redirección automática según tu rol y gestión segura de credenciales de acceso.", ["Todos"], "sec-02")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Iniciar sesión</div>
        <ul>
          <li>Ingresa tu <strong>correo corporativo</strong> y <strong>contraseña</strong>, y pulsa <strong>Ingresar al sistema</strong>.</li>
          <li>Usa el ícono del <strong>ojo</strong> para verificar tu clave antes de enviar y marca <strong>Recordar sesión</strong> en tu equipo habitual.</li>
          <li><strong>Redirección inteligente:</strong> Administradores y Supervisores entran al <strong>Panel Administrativo</strong>; Colaboradores entran directo a su <strong>Portal Móvil (/app)</strong>.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Protección, bloqueo y revalidación</div>
        <ul>
          <li>Si ingresas credenciales incorrectas, verás un aviso rojo indicando el error.</li>
          <li>Tras <strong>5 intentos fallidos consecutivos</strong> por <strong>correo + IP</strong>, el acceso se bloquea temporalmente por <strong>5 minutos</strong> (evita bloqueos desde redes externas).</li>
          <li><strong>Seguridad activa:</strong> cada <strong>5 minutos</strong> la sesión revalida tu estado activo, rol y sede asignada automáticamente.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Cambiar tu propia contraseña</div>
        <ul>
          <li><strong>En el Panel:</strong> abre tu perfil arriba a la derecha y elige <strong>Cambiar contraseña</strong>.</li>
          <li><strong>En el Portal Móvil:</strong> toca el botón de llave (<strong>Cambiar contraseña</strong>) en la barra superior.</li>
          <li>Ingresa tu clave actual y la nueva cumpliendo la política: <strong>mínimo 8 caracteres, 1 mayúscula, 1 minúscula y 1 número o símbolo</strong>.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Si un colaborador olvida su clave</div>
        <ul>
          <li>El colaborador no necesita crear otra cuenta: debe solicitar el reseteo a un <strong>Administrador</strong>.</li>
          <li>El Admin entra a <strong>Colaboradores</strong>, ubica la fila del trabajador y pulsa <strong>Restablecer Contraseña</strong> (ícono de llave).</li>
          <li>El sistema genera una <strong>clave temporal segura</strong> lista para copiar y enviar por WhatsApp al trabajador.</li>
        </ul>
      </div>
    </div>

    {section_banner("03", "EMPEZAR", "Moverte por el panel y Soporte", "Navegación estructurada en tres bloques, barra superior inteligente y canales de ayuda oficial para Hotel Italia.", ["Admin", "Supervisor"], "sec-03")}

    <div class="grid-3">
      <div class="card">
        <div class="card-title">Menú lateral izquierdo</div>
        <ul>
          <li><strong>Principal:</strong> Command Center (LIVE), Asistencias &amp; Turnos, Permisos &amp; Ausencias, Colaboradores.</li>
          <li><strong>Operaciones:</strong> Sedes, Departamentos, Horarios, Feriados, Auditoría (LOGS), Red Kiosks, Reportes y Configuración.</li>
          <li><strong>Entornos rápidos:</strong> abre el <strong>Portal Colaborador</strong> o el <strong>Terminal Kiosk (F11)</strong>.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Barra superior y experiencia móvil</div>
        <ul>
          <li><strong>Ruta activa y Campana:</strong> muestra Hotel Italia, pantalla actual y alertas en vivo de tardanzas, DNI y permisos.</li>
          <li><strong>Tema visual y Perfil:</strong> alterna modo claro/oscuro, cambia tu clave o cierra sesión.</li>
          <li><strong>Diseño adaptable:</strong> en celulares todas las tablas pasan a <strong>tarjetas móviles</strong> (sin scroll forzado) y las tarjetas KPI de Asistencias/Ausencias permiten filtrar con un toque.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Manual y Soporte WhatsApp</div>
        <ul>
          <li><strong>Manual Hotel Italia (PDF):</strong> disponible para Admins en el menú lateral, ícono de libro en la barra superior, menú de perfil y Configuración. Permite <strong>Descargar</strong> o <strong>Leer</strong> en pestaña nueva.</li>
          <li><strong>Soporte WhatsApp:</strong> botón exclusivo para Admins en menú lateral y perfil que abre chat directo con soporte técnico incluyendo tus datos de sesión.</li>
        </ul>
      </div>
    </div>
  </div>
  {page_footer(4)}
</section>

<!-- ==================== PAGE 5: 04 ROLES Y PERMISOS ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("04", "EMPEZAR", "Roles y permisos en Hotel Italia", "Qué puede ver y ejecutar cada perfil dentro de la plataforma para mantener el orden operativo y la seguridad.", ["Todos"], "sec-04")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Administrador / Super Admin</div>
        <p>Responsable de RR. HH., Gerencia o Sistemas. Tiene acceso total a los 12 módulos del panel: alta/baja de personal, restablecimiento de claves, ajuste de Kardex vacacional, creación de sedes/áreas/horarios, claves API de Kiosks, exportación de Pre-Planilla contable, <strong>Auditoría de Sistema</strong>, <strong>Configuración Segura</strong>, descarga del Manual y Soporte WhatsApp.</p>
      </div>
      <div class="card">
        <div class="card-title">Supervisor de Turno / Jefe de Área</div>
        <p>Opera acotado <strong>exclusivamente a su Sede asignada</strong>. Monitorea el <strong>Command Center</strong> de su sede, valida marcaciones manuales por DNI con foto, justifica incidencias, aprueba horas extras, gestiona permisos, rota turnos en la Matriz Semanal y consulta reportes. Además, los <strong>Supervisores también registran asistencia diaria</strong> en el Kiosco.</p>
      </div>
      <div class="card">
        <div class="card-title">Colaborador / Personal Operativo</div>
        <p>Accede exclusivamente a su <strong>Portal del Colaborador (/app)</strong> desde el celular. Visualiza su QR dinámico (que cambia cada 30 segundos), consulta sus marcaciones del día y métricas del mes calendario, solicita vacaciones o descansos médicos adjuntando foto/PDF, revisa si fueron aprobados y descarga sus constancias de justificación.</p>
      </div>
      <div class="card">
        <div class="card-title">Terminal Kiosk (PWA Dedicada · Recepción)</div>
        <p>App independiente instalable desde <code>/kiosk</code> (<strong>Presenxa Kiosk</strong>) para la tablet fija de recepción. Abre directo en el tótem sin pedir inicio de sesión, conserva su Clave API en el equipo y opera las 24 horas leyendo QR dinámicos, tarjetas/llaveros NFC y DNI manual con foto automática.</p>
      </div>
    </div>

    <div class="subhead">Matriz comparativa de capacidades por rol</div>

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 37%;">Capacidad / Acción en el sistema</th>
          <th style="width: 21%; text-align: center;">Administrador</th>
          <th style="width: 21%; text-align: center;">Supervisor</th>
          <th style="width: 21%; text-align: center;">Colaborador</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">Monitorear Command Center y stream de marcaciones en vivo</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Todas las sedes</td>
          <td style="text-align: center; color: #1e40af; font-weight: 600;">✔ Solo su sede</td>
          <td style="text-align: center; color: #94a3b8;">—</td>
        </tr>
        <tr>
          <td class="td-bold">Aprobar / Rechazar marcación manual por DNI (viendo foto)</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Sí</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ En su sede</td>
          <td style="text-align: center; color: #94a3b8;">—</td>
        </tr>
        <tr>
          <td class="td-bold">Justificar incidencias, emitir Certificados y aprobar Horas Extras</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Sí</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ En su sede</td>
          <td style="text-align: center; color: #1e40af; font-weight: 600;">Descarga su constancia</td>
        </tr>
        <tr>
          <td class="td-bold">Solicitar permisos/vacaciones con sustento y ver estado</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Crea y Aprueba</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ En su sede</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Solicita en su Portal</td>
        </tr>
        <tr>
          <td class="td-bold">Ajustar saldos anuales en el Kardex Vacacional</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Sí</td>
          <td style="text-align: center; color: #1e40af; font-weight: 600;">Consulta en su sede</td>
          <td style="text-align: center; color: #94a3b8;">—</td>
        </tr>
        <tr>
          <td class="td-bold">Crear/editar usuarios, importar Excel y restablecer claves</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Todos los roles</td>
          <td style="text-align: center; color: #1e40af; font-weight: 600;">Solo EMPLEADO (su sede)</td>
          <td style="text-align: center; color: #1e40af; font-weight: 600;">Cambia su propia clave</td>
        </tr>
        <tr>
          <td class="td-bold">Configurar Horarios, Matriz Semanal, Sedes, Áreas y Feriados</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Completo</td>
          <td style="text-align: center; color: #1e40af; font-weight: 600;">Horarios/Matriz (su sede)</td>
          <td style="text-align: center; color: #94a3b8;">Ve su turno asignado</td>
        </tr>
        <tr>
          <td class="td-bold">Exportar Reportes, Pre-Planilla Contable (.xlsx) y Acta PDF</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Todas las sedes</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Solo su sede</td>
          <td style="text-align: center; color: #94a3b8;">—</td>
        </tr>
        <tr>
          <td class="td-bold">Auditoría, Configuración Segura, Manual Admin y Jobs SOD/EOD</td>
          <td style="text-align: center; color: #166534; font-weight: 700;">✔ Admin (Jobs: Super Admin)</td>
          <td style="text-align: center; color: #94a3b8;">Oculto / Restringido</td>
          <td style="text-align: center; color: #94a3b8;">—</td>
        </tr>
      </tbody>
    </table>
  </div>
  {page_footer(5)}
</section>

<!-- ==================== PAGE 6: 05 COMMAND CENTER ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("05", "PANEL PRINCIPAL", "Command Center", "Tu centro de mando diario: responde en segundos cómo va la asistencia del hotel hoy y dónde debes intervenir.", ["Admin", "Supervisor"], "sec-05")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Indicadores de cabecera y tarjetas KPI</div>
        <ul>
          <li><strong>Asistencia Global (%):</strong> porcentaje de asistencia del día comparado frente a la semana anterior.</li>
          <li><strong>Índice de Puntualidad:</strong> porcentaje de ingresos a tiempo y minutos promedio de retraso.</li>
          <li><strong>Incidencias Críticas:</strong> suma inmediata de ausentes, abandonos de puesto y justificados.</li>
          <li><strong>Red de Kioscos:</strong> terminales activos en recepción/puerta y conteo de escaneos.</li>
          <li><strong>6 Tarjetas operativas:</strong> Total Esperados, Presentes, Tardanzas, Ausentes, Abandono y Justificados.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Gráficos de tráfico y cobertura por área</div>
        <ul>
          <li><strong>Curva de Tráfico de Marcaciones:</strong> conmuta entre las vistas <strong>Hoy</strong>, <strong>Ayer</strong> y <strong>Semana</strong> para comparar horas punta de entrada y salida.</li>
          <li><strong>Densidad de Accesos:</strong> bloques de 15 minutos junto con la distribución por método (<strong>QR</strong>, <strong>NFC</strong> y <strong>PIN/DNI</strong>).</li>
          <li><strong>Cumplimiento por Área:</strong> muestra el porcentaje de cobertura de cada departamento del hotel con insignia <strong>Óptimo</strong> o <strong>Alerta</strong> y enlace directo a Reportes.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Stream de marcaciones en vivo</div>
        <ul>
          <li>Cada vez que un colaborador marca en la tablet, su registro aparece en tiempo real sin recargar la página.</li>
          <li>Muestra nombre del colaborador, hora exacta, método utilizado (QR, NFC o DNI), área, terminal Kiosk y badge de estado.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Banner de Excepción Prioritaria y Acciones</div>
        <ul>
          <li>Si un colaborador marcó manualmente con su DNI, aparece un <strong>banner de alerta prioritaria</strong> en la parte superior.</li>
          <li>Pulsa <strong>Revisar / Resolver Incidencia</strong> para ver la foto capturada por el Kiosco y aprobarla con <strong>Aprobar y Registrar</strong>.</li>
          <li>En la cabecera dispones además del botón de descarga del <strong>Manual Hotel Italia (PDF)</strong> y exportación rápida.</li>
        </ul>
      </div>
    </div>

    <div class="callout-lime">
      <div class="callout-title">Rutina recomendada para el cambio de turno en Hotel Italia</div>
      <div class="callout-text">
        <strong>1. Al iniciar cada turno (mañana, tarde o noche):</strong> abre el Command Center y verifica que todos los Kiosks estén en línea.<br>
        <strong>2. Pasados 15 minutos de la hora de entrada:</strong> revisa si hay alertas rojas/ámbar de DNI pendiente o departamentos en estado <em>Alerta</em>.<br>
        <strong>3. Si detectas una ausencia o tardanza:</strong> haz clic hacia <strong>Asistencias &amp; Turnos</strong> para justificar, contactar al colaborador o cubrir el puesto.
      </div>
    </div>
  </div>
  {page_footer(6)}
</section>

<!-- ==================== PAGE 7: 06 ASISTENCIAS & TURNOS (PARTE 1) ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("06", "PANEL PRINCIPAL", "Asistencias & Turnos (Control Diario)", "Revisa quién marcó en cada turno, valida marcaciones por DNI con fotografía y aprueba horas extras.", ["Admin", "Supervisor"], "sec-06")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Navegar por fechas y filtrar</div>
        <ul>
          <li><strong>Control de fecha:</strong> usa las flechas simples para ir al <strong>día anterior/siguiente</strong>, las flechas dobles para saltar <strong>una semana (-7d / +7d)</strong> o toca la fecha para abrir el calendario.</li>
          <li><strong>Menú "Saltar a":</strong> atajos directos a <em>Hoy, Ayer, Hace 7 días, Hace 15 días, Hace 30 días</em> o <em>Hace 60 días</em>.</li>
          <li><strong>Filtros combinados:</strong> busca por nombre, DNI o correo, y filtra por <strong>Estado</strong>, <strong>Sede</strong> y <strong>Departamento</strong>.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Cómo leer la tabla de asistencias</div>
        <ul>
          <li><strong>Colaborador y Dispositivo:</strong> nombre, cargo, DNI, sede y el Kiosk donde realizó la marcación.</li>
          <li><strong>Hora de Entrada:</strong> hora exacta, método (<em>QR Dinámico</em>, <em>Pulsera/Tarjeta NFC</em> o <em>Manual DNI</em>) y minutos de retraso (<code>+Xm</code>).</li>
          <li><strong>Salida / Progreso:</strong> en turnos continuos muestra la hora de salida y horas trabajadas; en <strong>turnos partidos</strong> muestra los dos tramos (<code>T1</code> y <code>T2</code>).</li>
          <li><strong>Auditoría y Tolerancia:</strong> indica validación criptográfica (<code>HSM SHA-256 Validado</code>) y si usó o excedió la tolerancia semanal.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Validar marcaciones manuales por DNI</div>
        <ul>
          <li>Cuando alguien olvida su fotocheck/celular y marca digitando su DNI en el Kiosco, la fila se resalta en color ámbar con el badge <strong>VALIDAR DNI</strong>.</li>
          <li>La columna de auditoría indica <em>"Marcó DNI por olvido de tarjeta · Captura fotográfica disponible"</em>.</li>
          <li>Usa los botones rápidos de la fila: <strong>✔ Aprobar Asistencia</strong> (confirma el ingreso) o <strong>✖ Rechazar y marcar Inasistencia</strong> (si la foto no corresponde).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Control y aprobación de Horas Extras (H.E.)</div>
        <ul>
          <li>Si un colaborador se retira <strong>15 minutos o más</strong> después de su hora programada de salida, el sistema calcula automáticamente el sobretiempo.</li>
          <li>Debajo de la hora de salida aparece el badge ámbar <strong>+Xh Ym H.E. (Pend.)</strong>.</li>
          <li>Abre el menú de acciones (<code>⋮</code>) de esa fila y elige <strong>Aprobar Horas Extras</strong> (pasa a verde <code>✓</code> y suma a la Pre-Planilla) o <strong>Rechazar Horas Extras</strong> (<code>✗</code> tachado).</li>
        </ul>
      </div>
    </div>

    <div class="callout-amber">
      <div class="callout-title">Importante sobre los turnos partidos y nocturnos en Asistencias</div>
      <div class="callout-text">
        • En <strong>Turnos Partidos (4 marcaciones)</strong>, mientras el colaborador está en su segundo tramo verás el indicador <code>T2 en curso</code>.<br>
        • En <strong>Turnos Nocturnos (ej. 23:00 a 07:00)</strong>, el registro pertenece a la fecha en que inició el turno (23:00) y permanece con el indicador verde <code>Turno en curso</code> hasta que marque su salida a la mañana siguiente.
      </div>
    </div>
  </div>
  {page_footer(7)}
</section>

<!-- ==================== PAGE 8: 06.B JUSTIFICACIONES, CERTIFICADOS Y TAREAS ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("06.B", "PANEL PRINCIPAL", "Justificaciones, Certificados y Tareas", "Documenta tardanzas o faltas con sustento, emite constancias oficiales firmables y ejecuta procesos de apertura y cierre.", ["Admin", "Supervisor"], "sec-06b")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Justificar con Catálogo Contextual</div>
        <ul>
          <li>Pulsa el botón celeste <strong>Justificar</strong> (ícono de escudo) en cualquier registro con tardanza, falta, incompleto o abandono.</li>
          <li>El modal muestra un <strong>catálogo inteligente de motivos</strong> según el caso:
            <br>— <em>Para Tardanzas:</em> Congestión vehicular/transporte, Atención médica matutina, Comisión matutina, Emergencia doméstica.
            <br>— <em>Para Incompletos:</em> Olvido involuntario de salida, Falla técnica en tótem/red, Comisión externa al cierre, Salida anticipada autorizada.</li>
          <li>Elige la resolución (<strong>Falta Justificada</strong> o <strong>Permiso Pre-Aprobado</strong>), detalla el sustento y <strong>adjunta el comprobante</strong> (JPG, PNG, WebP o PDF hasta 5 MB).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Constancia Oficial de Justificación (PDF)</div>
        <ul>
          <li>Una vez guardada la justificación, o al pulsar <strong>Ver Justificación / Sustento</strong> (ícono de ojo) en un registro ya justificado, puedes abrir la <strong>Constancia Oficial</strong>.</li>
          <li>El sistema genera un documento formal con el <strong>membrete y RUC de Hotel Italia</strong>, datos del colaborador, horas marcadas, categoría y detalle del motivo, auditoría de quién lo aprobó y <strong>bloques de firma</strong> para Jefatura y Colaborador.</li>
          <li>Pulsa <strong>Imprimir / Guardar PDF</strong> para archivarlo en el legajo físico o entregarle copia al trabajador.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Ajustar registro manual y Exportar el día</div>
        <ul>
          <li><strong>Ajustar registro (ícono lápiz ámbar):</strong> permite corregir manualmente el estado, las horas de Entrada/Salida del <strong>Tramo 1</strong> y del <strong>Tramo 2</strong>, los minutos de tardanza y añadir la nota obligatoria de auditoría.</li>
          <li><strong>Menú Exportar:</strong> descarga los registros de la fecha filtrada en <strong>Excel Ejecutivo (.xlsx)</strong>, <strong>Documento PDF Oficial (.pdf)</strong> o <strong>Archivo CSV Plano (.csv)</strong>.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Consola de Tareas del Día (SOD / EOD)</div>
        <ul>
          <li>El botón <strong>Tareas (SOD/EOD)</strong> muestra el estado del planificador y permite a <strong>Super Admin</strong> disparar manualmente los 3 procesos:
            <br>1. <strong>Apertura de Jornada (SOD · 00:01 AM automático):</strong> crea los registros <code>PENDIENTE</code> de empleados y supervisores programados hoy.
            <br>2. <strong>Monitor de Tardanzas (bajo demanda / cron externo):</strong> detecta quién no ha marcado entrada y envía alerta Push.
            <br>3. <strong>Cierre de Fin de Día (EOD · 10:00 AM +1d automático):</strong> calcula horas trabajadas y asigna <code>AUSENTE</code> o <code>INCOMPLETO</code>.</li>
        </ul>
      </div>
    </div>

    <div class="subhead">Ficha individual del colaborador (al tocar el nombre en la tabla)</div>
    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 26%;">Sección de la Ficha</th>
          <th style="width: 74%;">Qué puedes consultar y hacer sin salir de Asistencias</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">Turno y Registro de Hoy</td>
          <td>Muestra el horario asignado hoy, sede, terminal Kiosk, hora real de entrada/salida, tardanza, horas laboradas y nota de auditoría.</td>
        </tr>
        <tr>
          <td class="td-bold">Pestaña Historial de Incidencias</td>
          <td>Resume todas las tardanzas, faltas y permisos del colaborador filtrando por <em>Mes actual, Mes anterior, Últimos 90 días</em> o todo el año.</td>
        </tr>
        <tr>
          <td class="td-bold">Acciones rápidas</td>
          <td>Permite <strong>Copiar DNI</strong> al portapapeles o pulsar <strong>Gestionar en Usuarios</strong> para ir directo a su perfil y credencial QR.</td>
        </tr>
      </tbody>
    </table>
  </div>
  {page_footer(8)}
</section>

<!-- ==================== PAGE 9: 07 PERMISOS, AUSENCIAS Y KARDEX ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("07", "PANEL PRINCIPAL", "Permisos, Ausencias y Kardex Vacacional", "Gestiona solicitudes de vacaciones, descansos médicos y licencias, y controla el saldo anual de días por colaborador.", ["Admin", "Supervisor"], "sec-07")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Vista 1: Solicitudes de Permiso</div>
        <ul>
          <li><strong>4 Tarjetas de resumen:</strong> <em>Pendientes de Revisión, Aprobadas, Rechazadas</em> y <em>Ausentes Hoy (en goce de permiso/vacaciones)</em>.</li>
          <li><strong>Filtros rápidos:</strong> busca por nombre/DNI y filtra por <strong>Estado</strong> (Todos, Pendientes, Aprobados, Rechazados), <strong>Tipo de licencia</strong> y <strong>Departamento</strong>.</li>
          <li><strong>Tipos soportados:</strong> <em>Vacaciones, Descanso Médico, Permiso Personal, Maternidad / Paternidad</em> y <em>Licencia por Luto</em>.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Registrar, aprobar o rechazar solicitudes</div>
        <ul>
          <li><strong>Nueva Solicitud:</strong> registra un permiso desde el panel eligiendo colaborador, tipo, fecha de inicio y fin, motivo y subiendo el archivo de sustento (PDF/imagen).</li>
          <li><strong>Ver Sustento:</strong> abre el certificado médico o documento adjunto en una pestaña nueva.</li>
          <li><strong>Aprobar (✔):</strong> autoriza las fechas; el sistema no marcará falta en esos días.</li>
          <li><strong>Rechazar (✖):</strong> abre un diálogo para escribir el <strong>motivo de rechazo</strong> (visible para el trabajador en su portal).</li>
        </ul>
      </div>
    </div>

    <div class="subhead">Vista 2: Kardex Vacacional (Control de Saldos Anuales)</div>
    <p style="font-size: 7.9pt; color: #243b53;">
      En la esquina superior derecha de <strong>Permisos &amp; Ausencias</strong>, usa el conmutador <strong>Solicitudes / Kardex Vacacional</strong> para abrir la matriz contable de vacaciones del año en curso:
    </p>

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 24%;">Columna del Kardex</th>
          <th style="width: 76%;">Cómo se calcula y qué significa</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">Días Anuales Base</td>
          <td>Derecho vacacional anual del colaborador según su régimen laboral (por defecto <strong>30 días</strong> por año en régimen general).</td>
        </tr>
        <tr>
          <td class="td-bold">Ajuste Manual (+ / -)</td>
          <td>Días acumulados de periodos anteriores (<code>+</code>) o descuentos/adelantos previos (<code>-</code>) ingresados por RR. HH.</td>
        </tr>
        <tr>
          <td class="td-bold">Total Asignado</td>
          <td>Suma exacta de <code>Días Anuales Base + Ajuste Manual</code> disponibles para el periodo.</td>
        </tr>
        <tr>
          <td class="td-bold">Días Gozados</td>
          <td>Total de días de tipo <strong>Vacaciones</strong> con estado <strong>Aprobado</strong> que el colaborador ya ha tomado en el año.</td>
        </tr>
        <tr>
          <td class="td-bold">Pendientes</td>
          <td>Días solicitados en trámites de vacaciones que aún están esperando aprobación.</td>
        </tr>
        <tr>
          <td class="td-bold">Saldo Disponible</td>
          <td>Días restantes efectivos (<code>Total Asignado - Días Gozados</code>). Se resalta en verde si tiene saldo, ámbar si quedan pocos días o rojo si se agotó.</td>
        </tr>
      </tbody>
    </table>

    <div class="callout-lime">
      <div class="callout-title">¿Cómo ajustar el saldo vacacional de un colaborador?</div>
      <div class="callout-text">
        En la vista <strong>Kardex Vacacional</strong>, haz clic en el botón <strong>Ajustar</strong> al final de la fila del colaborador. Podrás modificar sus <strong>Días Anuales Base</strong> (ej. 15 o 30 días) y el <strong>Ajuste Manual</strong> (ej. <code>+5</code> por días pendientes del año pasado o <code>-3</code> por adelanto de vacaciones) y pulsar <strong>Guardar Saldo</strong>.
      </div>
    </div>
  </div>
  {page_footer(9)}
</section>

<!-- ==================== PAGE 10: 08 COLABORADORES (PARTE 1) ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("08", "PANEL PRINCIPAL", "Colaboradores (Padrón y Credenciales)", "Administra las altas, bajas, turnos, tarjetas NFC, credenciales QR y contraseñas de todo el personal de Hotel Italia.", ["Admin", "Supervisor"], "sec-08")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Buscar, filtrar y revisar el padrón</div>
        <ul>
          <li><strong>Indicadores superiores:</strong> Total de Usuarios, Colaboradores Activos, Personal con Turno y Roles de Gestión.</li>
          <li><strong>Filtros rápidos:</strong> busca por nombre, apellido, DNI o correo; filtra por <strong>Rol</strong> (Admin, Supervisor, Empleado), <strong>Sede</strong>, <strong>Departamento</strong> y <strong>Estado</strong> (Activos / Inactivos).</li>
          <li>Al hacer clic sobre cualquier fila, el <strong>visor lateral derecho</strong> muestra al instante su tarjeta <strong>PRESENXA PASS</strong> con su código QR oficial.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Crear o editar un colaborador</div>
        <ul>
          <li>Pulsa <strong>Nuevo Usuario</strong> y completa: nombres, apellidos, DNI, correo, teléfono/WhatsApp, cumpleaños, rol, <strong>Sede Principal / Sedes Adicionales</strong>, <strong>Área Principal / Áreas Secundarias</strong> y horario.</li>
          <li><strong>Contraseña inicial obligatoria al crear:</strong> mínimo 8 caracteres, 1 número y 1 símbolo, con botones <strong>Generar clave</strong> (<code>PrxAB-1234</code>), <strong>Ver</strong> y <strong>Copiar</strong>. Al editar, dejarla vacía conserva la clave actual.</li>
          <li><strong>Personal multi-sede / multi-área:</strong> los Supervisores ven al colaborador en todas sus sedes asignadas, y en turno partido el sistema registra incluso si trabajó Tramo 1 y Tramo 2 en sedes distintas.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Credencial QR y Tarjeta / Llavero NFC</div>
        <ul>
          <li><strong>Ver y Validar Credencial QR:</strong> amplía el fotocheck digital, descárgalo en alta resolución o envíalo a impresión.</li>
          <li><strong>Regenerar QR (Revocación inmediata):</strong> si un trabajador pierde su fotocheck impreso, pulsa <strong>Regenerar</strong>; el código anterior queda anulado al instante.</li>
          <li><strong>Vincular NFC:</strong> en el formulario del usuario, ubica el campo <strong>UID Tarjeta NFC</strong>, acerca la tarjeta o llavero al lector USB o escribe su código hexadecimal.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Restablecer clave y Excepción por 1 día</div>
        <ul>
          <li><strong>Restablecer Contraseña (ícono llave):</strong> genera una contraseña temporal segura para el colaborador y muéstrala en pantalla con botón para copiarla y enviársela.</li>
          <li><strong>Desvincular Dispositivo Móvil (ícono teléfono):</strong> si el colaborador cambió o formateó su celular, libera su vinculación para que registre el nuevo equipo en su próxima marcación móvil.</li>
          <li><strong>Excepción de Horario / Sede (ícono calendario celeste):</strong> asigna un turno distinto, otra sede o un <strong>Día Libre / Descanso</strong> para una fecha específica sin cambiar su horario habitual.</li>
          <li><strong>Activar / Desactivar:</strong> dar de baja a un trabajador bloquea su acceso pero <strong>conserva intacto su historial</strong> de asistencias.</li>
        </ul>
      </div>
    </div>

    <div class="callout-navy">
      <div class="callout-title">Diferencia entre QR Impreso (Fotocheck) y QR Dinámico (App Móvil)</div>
      <div class="callout-text">
        El fotocheck físico impreso desde <strong>Colaboradores</strong> utiliza el token oficial permanente del trabajador (ideal para personal que no usa celular durante su turno), mientras que el <strong>Portal del Colaborador (/app)</strong> genera un QR dinámico firmado con marca de tiempo que rota cada 30 segundos para evitar capturas de pantalla. Ambos son reconocidos instantáneamente por el Kiosco.
      </div>
    </div>
  </div>
  {page_footer(10)}
</section>

<!-- ==================== PAGE 11: 08.B ACCIONES MASIVAS, IMPRESIÓN E IMPORTACIÓN ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("08.B", "PANEL PRINCIPAL", "Acciones en Lote, Fotochecks e Importación", "Selecciona múltiples colaboradores en la tabla para aplicar cambios masivos, imprimir credenciales o importar/exportar en Excel.", ["Admin", "Supervisor"], "sec-08b")}

    <div class="subhead">Barra Flotante de Acciones Masivas (al marcar casillas en la tabla)</div>
    <p style="font-size: 7.9pt; color: #243b53;">
      Al seleccionar uno o varios colaboradores con las casillas de verificación de la izquierda, emerge en la parte inferior una barra oscura con <strong>4 herramientas en lote</strong>:
    </p>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">1. Credenciales (Estudio de Impresión)</div>
        <ul>
          <li>Abre el diseñador de fotochecks para todos los seleccionados.</li>
          <li><strong>Formato de salida:</strong> elige entre <strong>Hoja A4 (8 tarjetas por página con guías de corte)</strong> o <strong>Tarjeta PVC CR80 individual</strong> (para impresoras térmicas de carnets).</li>
          <li><strong>Personalización:</strong> orientación <em>Vertical</em> u <em>Horizontal</em>, color de acento corporativo, inclusión de reverso con políticas de seguridad y descarga directa en <strong>PDF</strong> o <strong>Imágenes PNG HD</strong>.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">2. Excepción (Cambio Temporal en Lote)</div>
        <ul>
          <li>Permite programar una <strong>Excepción de 1 Día</strong> para todo el grupo seleccionado al mismo tiempo (ej. personal de un evento especial o cambio de guardia en feriado).</li>
          <li>Selecciona la <strong>fecha exacta</strong>, elige si tendrán un <strong>Horario Especial</strong> (y sede opcional) o <strong>Día Libre / Descanso</strong>, escribe el motivo y confirma.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">3. Editar en Lote (Sede, Área, Rol o Turno)</div>
        <ul>
          <li>Cambia de una sola vez la <strong>Sede asignada</strong>, el <strong>Departamento</strong>, el <strong>Rol</strong> o el <strong>Horario fijo</strong> de todos los colaboradores marcados.</li>
          <li>Los campos que dejes en <em>"No modificar"</em> conservarán el valor individual que ya tenía cada trabajador.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">4. Baja Masiva (Desactivación Segura)</div>
        <ul>
          <li>Permite desactivar simultáneamente a un grupo de trabajadores que finalizaron contrato o temporada.</li>
          <li>Como medida de seguridad contra clics accidentales, el sistema solicita escribir la palabra <strong>DESACTIVAR</strong> antes de procesar la baja.</li>
        </ul>
      </div>
    </div>

    <div class="grid-2" style="margin-top: 2px;">
      <div class="card-white">
        <div class="card-title">Importar colaboradores desde Excel (.xlsx)</div>
        <ul>
          <li>Pulsa <strong>Importar</strong> y descarga la <strong>Plantilla Oficial .xlsx</strong> (incluye columna <strong>Contraseña</strong>).</li>
          <li>Si dejas celdas de contraseña vacías, elige entre <strong>Autogenerar clave única</strong> (<code>PrxXX-####</code>) o definir una <strong>Clave inicial fija</strong>: ningún usuario se crea sin acceso.</li>
          <li>Al finalizar, descarga el <strong>Excel de Credenciales Iniciales (.xlsx)</strong> con los correos y claves listas para repartir al personal.</li>
        </ul>
      </div>
      <div class="card-white">
        <div class="card-title">Menú Exportar Padrón (3 formatos)</div>
        <ul>
          <li>Exporta todo el padrón o solo los colaboradores seleccionados en:
            <br>1. <strong>Excel Corporativo (.xlsx):</strong> libro con pestañas de resumen, KPIs, cargos y turnos.
            <br>2. <strong>Padrón Oficial PDF (.pdf):</strong> documento membretado listo para imprimir y firmar.
            <br>3. <strong>Archivo CSV Plano (.csv):</strong> formato UTF-8 con BOM para sistemas externos.</li>
        </ul>
      </div>
    </div>
  </div>
  {page_footer(11)}
</section>

<!-- ==================== PAGE 12: 09 SEDES & 10 DEPARTAMENTOS ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("09", "OPERACIONES", "Sedes & Zonas", "Administra las ubicaciones físicas de Hotel Italia y consulta qué personal y terminales Kiosk operan en cada una.", ["Admin"], "sec-09")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Gestión de sedes operativas</div>
        <ul>
          <li><strong>Indicadores superiores:</strong> Total de Sedes, Sedes Operativas, Colaboradores Asignados y Kiosks Emparejados.</li>
          <li><strong>Crear o editar sede:</strong> registra el nombre comercial de la sede (ej. <em>Hotel Italia — Sede Principal</em>), dirección física y zona horaria oficial (<code>America/Lima</code>).</li>
          <li><strong>Geocerca móvil (Opcional):</strong> define latitud, longitud (o pulsa <strong>Usar mi ubicación</strong>) y el radio permitido en metros (100 m por defecto) para validar marcaciones desde el teléfono.</li>
          <li><strong>Activar o desactivar:</strong> cambia el estado operativo de una sede mediante confirmación.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Vistas, ficha lateral y acceso a Kiosks</div>
        <ul>
          <li><strong>Selector de vista:</strong> alterna entre vista de <strong>Tarjetas</strong> y vista de <strong>Tabla</strong>.</li>
          <li><strong>Ficha lateral de sede:</strong> al seleccionar una sede, el panel lateral muestra su dirección, código identificador único (con botón para copiar ID), conteo de trabajadores y acceso directo a la <strong>Red de Kiosks</strong>.</li>
        </ul>
      </div>
    </div>

    {section_banner("10", "OPERACIONES", "Departamentos y Áreas", "Estructura las áreas funcionales del hotel para segmentar horarios, reportes de cumplimiento y filtros de asistencia.", ["Admin"], "sec-10")}

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 25%;">Función</th>
          <th style="width: 75%;">Cómo funciona en la operación de Hotel Italia</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">Crear / Editar Área</td>
          <td>Pulsa <strong>Nuevo Departamento</strong> para registrar áreas como <em>Recepción y Conserjería, Housekeeping / Pisos, Restaurante y Cocina, Mantenimiento, Seguridad</em> o <em>Administración</em>.</td>
        </tr>
        <tr>
          <td class="td-bold">Indicadores y Vistas</td>
          <td>Consulta el total de departamentos creados, cuántos colaboradores pertenecen a cada área y alterna entre vista de <strong>Tarjetas</strong> y <strong>Tabla</strong>.</td>
        </tr>
        <tr>
          <td class="td-bold">Impacto en el Sistema</td>
          <td>Cada departamento creado habilita filtros directos en <strong>Asistencias</strong>, <strong>Permisos &amp; Ausencias</strong>, <strong>Colaboradores</strong>, <strong>Centro de Reportes</strong> y alimenta las barras de cobertura por área en el <strong>Command Center</strong>.</td>
        </tr>
        <tr>
          <td class="td-bold">Protección al Eliminar</td>
          <td>Para proteger la integridad de los reportes históricos, el sistema bloquea la eliminación de un departamento mientras tenga colaboradores asignados (primero debes reasignarlos a otra área).</td>
        </tr>
      </tbody>
    </table>

    <div class="callout-lime">
      <div class="callout-title">Consejo de organización para Hotel Italia</div>
      <div class="callout-text">
        Mantener a cada colaborador asignado a su <strong>Departamento</strong> correcto permite que en el <strong>Command Center</strong> identifiques de inmediato si falta personal en áreas críticas de atención al huésped (como <em>Recepción</em> o <em>Housekeeping</em>) y puedas exportar la Pre-Planilla filtrada por área.
      </div>
    </div>
  </div>
  {page_footer(12)}
</section>

<!-- ==================== PAGE 13: 11 HORARIOS, TURNOS 24/7 Y MATRIZ ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("11", "OPERACIONES", "Horarios, Turnos 24/7 y Matriz Semanal", "Configura turnos continuos, turnos partidos de 4 marcaciones, guardias nocturnas y rotaciones día por día.", ["Admin", "Supervisor"], "sec-11")}

    <div class="grid-3">
      <div class="card">
        <div class="card-title">1. Turno Continuo Diurno</div>
        <ul>
          <li>Jornada estándar de <strong>2 marcaciones</strong>: 1 Entrada y 1 Salida (ej. <em>08:00 AM a 05:00 PM</em>).</li>
          <li>Configura los minutos de <strong>tolerancia de entrada</strong> y los días laborables (Lun–Vie, Lun–Sáb o Todos).</li>
          <li>Puedes limitarlo a una sede específica o dejarlo disponible para todas las sedes.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">2. Turno Partido (2 Tramos)</div>
        <ul>
          <li>Ideal para <em>Restaurante, Cocina y Housekeeping</em> con corte intermedio.</li>
          <li>Exige <strong>4 marcaciones al día</strong>:
            <br>• <strong>Tramo 1:</strong> Entrada y Salida al receso.
            <br>• <strong>Tramo 2:</strong> Retorno y Salida final.</li>
          <li>Cada tramo posee su propia hora y su propia tolerancia de tardanza independiente.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">3. Turno Nocturno 24/7</div>
        <ul>
          <li>Diseñado para <em>Recepción Nocturna y Seguridad</em> cuando la salida es al día siguiente (ej. <strong>23:00 PM a 07:00 AM</strong>).</li>
          <li>El sistema detecta automáticamente que la hora de salida es menor a la de entrada y vincula la salida de la mañana siguiente a la misma jornada nocturna.</li>
        </ul>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Plantillas, Horas por Día y Asignación</div>
        <ul>
          <li><strong>Horas distintas por día de la semana:</strong> activa <em>Personalizar horas distintas por día</em> en un horario para definir horarios particulares recurrentes (ej. Lun 08:00–14:00, Mar 14:00–22:00, incluso partido o nocturno por día).</li>
          <li><strong>Plantillas y Asignación Masiva:</strong> clona horarios frecuentes o pulsa <strong>Asignar Masivamente</strong> para asignar un turno fijo a un grupo por sede.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Matriz de Rotación Semanal (/horarios/matriz)</div>
        <ul>
          <li>Cuadrícula de <strong>7 días (Lun–Dom)</strong>: haz clic en cualquier celda para cambiar turno, marcar <strong>Descanso</strong> o elegir un <strong>Área de cobertura</strong> (imputa esa jornada a otra área en planilla).</li>
          <li><strong>Copiar sem. anterior:</strong> replica en 1 clic las asignaciones de la semana previa a la semana actual; usa <strong>Restablecer Original</strong> para volver al horario base.</li>
        </ul>
      </div>
    </div>

    <div class="callout-lime">
      <div class="callout-title">¿Cuándo usar "Asignación Masiva" vs. "Matriz Semanal"?</div>
      <div class="callout-text">
        • Usa <strong>Asignación Masiva (en Horarios)</strong> cuando quieras definir el <strong>turno fijo habitual</strong> de un colaborador o grupo.<br>
        • Usa la <strong>Matriz de Rotación Semanal</strong> (o el botón <strong>Excepción</strong> en Colaboradores) cuando el personal rote de turno en días específicos de la semana o para programar los descansos rotativos del hotel.
      </div>
    </div>
  </div>
  {page_footer(13)}
</section>

<!-- ==================== PAGE 14: 12 FERIADOS & 13 RED DE KIOSKS ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("12", "OPERACIONES", "Gestor de Feriados", "Registra el calendario anual de días no laborables para que el sistema no marque faltas automáticas en fechas festivas.", ["Admin"], "sec-12")}

    <div class="grid-3">
      <div class="card">
        <div class="card-title">Registrar y gestionar</div>
        <ul>
          <li>Pulsa <strong>Nuevo Feriado</strong>, escribe el nombre oficial (ej. <em>Fiestas Patrias, Navidad</em>), elige la fecha y alcance (Global o Sede).</li>
          <li>Puedes <strong>eliminar</strong> cualquier feriado con confirmación (si necesitas cambiar una fecha, elimina y vuelve a crearla).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">3 Vistas de consulta</div>
        <ul>
          <li>Alterna entre el <strong>Calendario Anual de 12 meses</strong>, la vista en <strong>Cuadrícula</strong> y la vista en <strong>Tabla</strong>.</li>
          <li>Filtra por año específico e identifica el estado de cada fecha: <em>Pasado, Próximo</em> o <em>¡Hoy!</em></li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Efecto en Cierre EOD</div>
        <ul>
          <li>En los días declarados como feriado, el <strong>Cierre de Fin de Día (EOD)</strong> omite la penalización por inasistencia para quienes descansan, pero registra normalmente a quienes sí laboren en guardia.</li>
        </ul>
      </div>
    </div>

    {section_banner("13", "OPERACIONES", "Red de Kiosks y Diagnóstico en Vivo", "Monitorea la salud de las tablets de marcación en tiempo real, vincúlalas por QR (Fast-Pair) y audita la conectividad.", ["Admin"], "sec-13")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Monitoreo y Telemetría en Tiempo Real</div>
        <ul>
          <li><strong>Indicadores reales:</strong> Total de Terminales, Nodos En Línea, Sedes con Tótem y Escaneos Totales procesados.</li>
          <li><strong>Estados del terminal:</strong>
            <br>• <strong>Online (Verde):</strong> enviando latidos (<em>heartbeat</em>) activos.
            <br>• <strong>Offline Local (Ámbar):</strong> sin red temporalmente, guardando marcaciones en su memoria interna.
            <br>• <strong>Inactivo / Pendiente (Gris):</strong> desactivado o aún sin vincular.</li>
          <li>Cada tarjeta muestra su <strong>IP local</strong>, estado de <strong>heartbeat en vivo (≤2 min)</strong>, hora del último latido y jornadas registradas.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Vincular (Fast-Pair), Clave API y Diagnóstico</div>
        <ul>
          <li><strong>Nuevo Kiosk y Fast-Pair:</strong> crea el terminal asignándolo a una sede y pulsa <strong>Ver QR de Emparejamiento</strong>. Escanea ese QR desde la tablet en recepción y quedará vinculada en 2 segundos.</li>
          <li><strong>Ver / Rotar Clave API:</strong> permite copiar la clave secreta o regenerarla (rotarla desconecta la tablet actual hasta volver a vincularla).</li>
          <li><strong>Diagnóstico de Red en Tiempo Real:</strong> abre la consola técnica que mide en vivo la latencia a la base de datos, estado del motor de sincronización y salud nodo por nodo.</li>
        </ul>
      </div>
    </div>

    <div class="callout-navy">
      <div class="callout-title">Continuidad operativa sin internet (Modo Offline Buffer)</div>
      <div class="callout-text">
        Si el Wi-Fi del hotel sufre un corte, la tablet Kiosk <strong>no se detiene</strong>: sigue registrando marcaciones en su cola cifrada local y, apenas regresa la conexión, sincroniza todo el lote automáticamente respetando la hora exacta en que marcó cada colaborador.
      </div>
    </div>
  </div>
  {page_footer(14)}
</section>

<!-- ==================== PAGE 15: 14 CENTRO DE REPORTES Y PRE-PLANILLA ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("14", "OPERACIONES", "Centro de Reportes y Pre-Planilla", "Analítica ejecutiva, desgloses nominales interactivos y 4 formatos de exportación oficial para RR. HH. y Contabilidad.", ["Admin", "Supervisor"], "sec-14")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Filtros en cascada y por Colaborador</div>
        <ul>
          <li><strong>Periodo de análisis:</strong> elige entre <strong>Hoy</strong>, <strong>Semana</strong>, <strong>Mensual</strong> (selector de mes) o <strong>Rango personalizado</strong> (fecha inicial y final).</li>
          <li><strong>Segmentación en cascada:</strong> filtra por <strong>Sede</strong>, <strong>Departamento</strong> y <strong>Rol</strong> (Todos, Empleados, Supervisores).</li>
          <li><strong>Filtro por Colaborador Individual:</strong> buscador predictivo (por apellidos, nombres o DNI) que se adapta automáticamente a la sede y área elegidas para auditar el récord de una sola persona.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">KPIs, Gráficos y Desglose Nominal</div>
        <ul>
          <li><strong>4 KPIs ejecutivos:</strong> Tasa de Asistencia (%), Puntualidad Oficial (%), Tardanzas Acumuladas (minutos totales) y Salidas / Abandonos.</li>
          <li><strong>Distribución interactiva:</strong> tarjetas de <em>Presentes Puntuales, Tardanzas, Justificados / Licencias</em> e <em>Inasistencias Injustificadas</em>. <strong>Toca cualquiera de ellas</strong> para abrir el <strong>Desglose Nominal</strong> con buscador y descarga propia.</li>
          <li><strong>Gráficos:</strong> Evolución Diaria, Severidad de Tardanzas y <strong>Mapa de Calor (Heatmap)</strong> por día de la semana y hora.</li>
        </ul>
      </div>
    </div>

    <div class="subhead">Los 4 formatos del menú "Exportar" en el Centro de Reportes</div>

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 26%;">Formato de Exportación</th>
          <th style="width: 16%;">Etiqueta</th>
          <th style="width: 58%;">Contenido y para qué se utiliza en Hotel Italia</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">1. Excel Ejecutivo (.xlsx)</td>
          <td><span class="status-pill st-presente">Recomendado</span></td>
          <td>Libro Excel con encabezado institucional, KPIs, resumen por sedes (mostrando <code>Sede A / Sede B</code> si hubo turno partido multi-sede) y detalle de cada marcación con etiqueta <code>[Feriado Laborado]</code>.</td>
        </tr>
        <tr>
          <td class="td-bold">2. Tareo / Pre-Planilla (.xlsx)</td>
          <td><span class="status-pill st-he">Contabilidad</span></td>
          <td><strong>Sábana contable (1 fila por colaborador):</strong> consolida días efectivos, <strong>Feriados Desc.</strong>, <strong>Feriados Trab.</strong>, <strong>Horas Feriado</strong> y detalle de feriados laborados, desglose de áreas cubiertas, incompletos, tardanzas y horas extras aprobadas, más una <strong>Hoja 2: Feriados Trabajados</strong> lista para sobretasas.</td>
        </tr>
        <tr>
          <td class="td-bold">3. Documento PDF Oficial (.pdf)</td>
          <td><span class="status-pill st-ausente">Imprimible</span></td>
          <td>Vista previa del <strong>Acta Oficial de Asistencia</strong> con membrete, métricas de resumen (incluyendo jornadas/horas en feriado trabajado), tabla nominal y bloques de firma para Gerencia / RR. HH.</td>
        </tr>
        <tr>
          <td class="td-bold">4. Archivo CSV Plano (.csv)</td>
          <td><span class="status-pill st-justificado">ERP / Nómina</span></td>
          <td>Archivo plano delimitado por punto y coma (<code>;</code>) con codificación UTF-8 con BOM, diseñado para importación directa en sistemas contables o planillas externas.</td>
        </tr>
      </tbody>
    </table>

    <div class="callout-lime">
      <div class="callout-title">Consejo para el cierre de planilla mensual</div>
      <div class="callout-text">
        Antes de descargar el <strong>Tareo / Pre-Planilla (.xlsx)</strong> a fin de mes, verifica en <strong>Asistencias &amp; Turnos</strong> que no queden registros en estado <code>VALIDAR DNI</code> ni sobretiempos en estado <code>H.E. (Pend.)</code>, para que todas las horas extras aprobadas y justificaciones entren limpias al cálculo contable.
      </div>
    </div>
  </div>
  {page_footer(15)}
</section>

<!-- ==================== PAGE 16: 15 AUDITORÍA & 16 CONFIGURACIÓN ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("15", "OPERACIONES", "Auditoría de Sistema", "Consola inmutable de seguridad para investigar quién realizó un cambio, cuándo ocurrió y qué valores se modificaron.", ["Admin"], "sec-15")}

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 25%;">Capacidad</th>
          <th style="width: 75%;">Qué información muestra y cómo usarla</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">Métricas y Filtros</td>
          <td>Muestra el Total de Eventos Auditados, Ediciones Manuales, Justificaciones y Procesos del Sistema. Permite buscar por nombre/texto y filtrar por <strong>Tipo de Acción</strong> y <strong>Entidad Afectada</strong>.</td>
        </tr>
        <tr>
          <td class="td-bold">Actor vs. Sistema</td>
          <td>Distingue claramente si la acción fue ejecutada por un <strong>Administrador / Supervisor</strong> (con su nombre y rol) o por un <strong>Proceso Automático del Sistema</strong> (como la apertura SOD o el cierre EOD).</td>
        </tr>
        <tr>
          <td class="td-bold">Comparativa Antes / Después</td>
          <td>Al pulsar <strong>Ver detalle</strong> en un evento, abre un modal con fecha/hora exacta, ID copiable, comparativa visual de <strong>Datos Anteriores vs. Datos Nuevos</strong> y vista opcional en JSON bruto.</td>
        </tr>
      </tbody>
    </table>

    {section_banner("16", "OPERACIONES", "Configuración Segura", "Personaliza la identidad corporativa de Hotel Italia, los parámetros globales de tolerancia y la seguridad de los Kiosks.", ["Admin"], "sec-16")}

    <div class="grid-3">
      <div class="card">
        <div class="card-title">Marca e Identidad</div>
        <ul>
          <li><strong>Logotipo oficial:</strong> sube el logo en <strong>PNG, JPG o WebP</strong> (máx. 2 MB; por seguridad anti-XSS no se admite SVG) o restablece el original.</li>
          <li><strong>Datos de Hotel Italia:</strong> nombre comercial, rubro, RUC / NIF, teléfono, correo y dirección fiscal.</li>
          <li><strong>Color y Pie Legal:</strong> define el color de marca y el texto al pie para todas las Actas PDF y Constancias, con <strong>Vista Previa PDF</strong> en vivo.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Reglas de Marcación</div>
        <ul>
          <li><strong>Tolerancia de entrada:</strong> margen de cortesía (0–120 min) antes de clasificar como tardanza.</li>
          <li><strong>Ventana anticipada:</strong> minutos previos permitidos antes del inicio oficial del turno.</li>
          <li><strong>Vigencia del QR:</strong> fijada en <strong>30 segundos</strong> (solo lectura, rotación anti-suplantación).</li>
          <li><strong>Zona horaria:</strong> huso horario operativo de la organización (<code>America/Lima</code>).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Kiosco y Manual Oficial</div>
        <ul>
          <li><strong>Buffer Offline:</strong> activa o desactiva la cola local en tablets ante cortes de red (sincroniza por lotes cada 10 s).</li>
          <li><strong>Vinculación de tablets:</strong> las claves API y códigos Fast-Pair se gestionan por terminal desde <strong>Red de Kiosks</strong>.</li>
          <li><strong>Tarjeta Manual Oficial:</strong> bloque dedicado para <strong>Descargar el Manual de Hotel Italia (PDF)</strong> o abrirlo en el navegador.</li>
        </ul>
      </div>
    </div>

    <div class="callout-amber">
      <div class="callout-title">Recuerda guardar los cambios</div>
      <div class="callout-text">
        Cualquier ajuste realizado en <strong>Configuración Segura</strong> se aplica a toda la organización en cuanto pulsas el botón <strong>Guardar Cambios</strong> en la esquina inferior. Quedará registrado automáticamente en la consola de <strong>Auditoría</strong>.
      </div>
    </div>
  </div>
  {page_footer(16)}
</section>

<!-- ==================== PAGE 17: 17 PORTAL DEL COLABORADOR & 18 KIOSCO ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("17", "ENTORNOS", "Portal del Colaborador (/app)", "La aplicación móvil personal de cada trabajador de Hotel Italia: su fotocheck QR dinámico, su jornada y sus trámites.", ["Colaborador"], "sec-17")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">Credencial QR Dinámica y Jornada de Hoy</div>
        <ul>
          <li><strong>Instalable en el celular (PWA):</strong> permite agregar Presenxa a la pantalla de inicio y activar <strong>Notificaciones Push</strong>.</li>
          <li><strong>QR Dinámico (anti-captura):</strong> el código QR se actualiza solo cada <strong>30 segundos</strong>; una captura de pantalla antigua es rechazada automáticamente por el Kiosco.</li>
          <li><strong>Pantalla completa y Regeneración:</strong> toca el QR para ampliarlo al máximo brillo frente al Kiosco, o pulsa <strong>Regenerar código QR seguro</strong> si sospechas uso indebido.</li>
          <li><strong>Estado de Jornada en Vivo:</strong> muestra tu turno de hoy, sede, horas marcadas (incluyendo tramos de turno partido) y un <strong>saludo especial en tu cumpleaños</strong>.</li>
          <li><strong>Marcación desde tu Teléfono (GPS + Device Binding):</strong> permite marcar entrada y salida directo desde <code>/app</code>. Al primer marcaje vinculas tu teléfono único; si usas otro equipo, estás fuera de la geocerca o compartes teléfono, se activa el <strong>Modo Contingencia</strong> (selfie en vivo + aprobación del supervisor).</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Solicitudes, Historial, Constancias y Clave</div>
        <ul>
          <li><strong>Reportar Ausencia (Autoservicio):</strong> solicita vacaciones, descanso médico, permiso personal, maternidad/paternidad o luto adjuntando foto o PDF de sustento (máx. 5 MB).</li>
          <li><strong>Bandeja "Mis Solicitudes y Permisos":</strong> consulta en vivo si tu solicitud está <em>Pendiente</em>, <em>Aprobada</em> o <em>Rechazada</em> (mostrando el motivo de rechazo y enlace a tu adjunto).</li>
          <li><strong>Historial y Constancias:</strong> revisa tus marcaciones recientes y, si una incidencia fue justificada, pulsa <strong>Ver Constancia</strong> para descargar o imprimir tu certificado oficial.</li>
          <li><strong>Cambiar Contraseña:</strong> ícono de llave en la cabecera superior.</li>
        </ul>
      </div>
    </div>

    {section_banner("18", "ENTORNOS", "Kiosco de Marcación (/kiosk)", "El tótem interactivo en recepción o puerta de personal: lectura en menos de 1 segundo con confirmación visual y sonora.", ["Tablet"], "sec-18")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">3 Métodos de marcación en la Tablet</div>
        <ul>
          <li><strong>1. Código QR (Cámara):</strong> acerca el QR del celular o fotocheck impreso al visor central; la lectura es automática sin tocar la pantalla.</li>
          <li><strong>2. Tarjeta o Llavero NFC / RFID:</strong> acerca la credencial sin contacto al lector para registrar entrada, receso o salida al instante.</li>
          <li><strong>3. DNI Manual con Foto de Seguridad:</strong> si olvidaste tu QR/tarjeta, toca <strong>Marcar con DNI</strong>, digita tus 8 dígitos en el teclado táctil y mira a la cámara. El Kiosco tomará una <strong>foto de verificación</strong> y dejará el registro pendiente de aprobación por el supervisor.</li>
        </ul>
      </div>
      <div class="card">
        <div class="card-title">Instalación PWA Dedicada y Vinculación</div>
        <ul>
          <li><strong>App PWA Independiente (Presenxa Kiosk):</strong> abre <code>/kiosk</code> en la tablet y pulsa <strong>Agregar a pantalla de inicio</strong>. Se instala como app separada del Portal (<strong>Presenxa</strong>) y abre directo en el tótem <strong>sin pedir inicio de sesión</strong>.</li>
          <li><strong>Vinculación persistente:</strong> abre Ajustes (engrane superior) y escanea el <strong>QR Fast-Pair</strong> o pega la Clave API. La llave queda guardada en el equipo (<code>localStorage</code>) al recargar o cerrar la app; solo se borra si limpias los datos del navegador.</li>
          <li><strong>Controles y Celebración:</strong> cambio de cámara, <code>AF</code>, zoom, voz/timbre, pantalla completa (<code>F11</code>) y tarjeta de confirmación con confeti en cumpleaños.</li>
        </ul>
      </div>
    </div>
  </div>
  {page_footer(17)}
</section>

<!-- ==================== PAGE 18: 19 ESTADOS DE ASISTENCIA Y CICLO ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("19", "REFERENCIA", "Estados de asistencia y Ciclo de marcación", "Significado exacto de cada etiqueta de color que verás en el Command Center, Asistencias, Reportes y Portal Móvil.", ["Todos"], "sec-19")}

    <div class="grid-3">
      <div class="card">
        <span class="status-pill st-presente">PRESENTE</span>
        <p>Marcó su entrada a tiempo (o dentro de los minutos de tolerancia/cortesía permitidos por su horario).</p>
      </div>
      <div class="card">
        <span class="status-pill st-tarde">TARDANZA</span>
        <p>Registró su entrada superando el límite de tolerancia configurado. Acumula minutos de retraso si no se justifica.</p>
      </div>
      <div class="card">
        <span class="status-pill st-ausente">AUSENTE</span>
        <p>No registró asistencia en toda su jornada programada (asignado tras el cierre EOD o al rechazar un DNI inválido).</p>
      </div>
      <div class="card">
        <span class="status-pill st-abandono">ABANDONO</span>
        <p>Se detectó salida sin retorno superior al límite permitido o abandono de puesto sin autorización de jefatura.</p>
      </div>
      <div class="card">
        <span class="status-pill st-justificado">JUSTIFICADO / PERMISO</span>
        <p>Incidencia cubierta por una justificación aprobada (con Constancia Oficial) o por una solicitud de permiso/vacaciones aprobada.</p>
      </div>
      <div class="card">
        <span class="status-pill st-dni">VALIDAR DNI</span>
        <p>Marcación manual realizada digitando DNI en el Kiosco. Incluye foto de cámara y espera aprobación del Supervisor/Admin.</p>
      </div>
      <div class="card">
        <span class="status-pill st-pendiente">PENDIENTE / EN TURNO</span>
        <p><code>PENDIENTE</code>: turno programado para hoy que aún no inicia. <code>Turno en curso</code>: ya marcó entrada y está trabajando.</p>
      </div>
      <div class="card">
        <span class="status-pill st-feriado">FERIADO / INCOMPLETO</span>
        <p><code>FERIADO</code>: día no laborable oficial. <code>INCOMPLETO</code>: marcó entrada pero olvidó registrar su salida al cierre del día.</p>
      </div>
      <div class="card">
        <span class="status-pill st-he">+Xh Ym H.E. (HORAS EXTRAS)</span>
        <p>Sobretiempo ≥ 15 min al marcar salida. Aparece como <code>(Pend.)</code> en ámbar, <code>✓</code> en verde al aprobarse o <code>✗</code> si se rechaza.</p>
      </div>
    </div>

    <div class="subhead"> Secuencia de marcaciones según el tipo de turno</div>
    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 24%;">Modalidad de Turno</th>
          <th style="width: 18%;">Marcación 1</th>
          <th style="width: 18%;">Marcación 2</th>
          <th style="width: 18%;">Marcación 3</th>
          <th style="width: 22%;">Marcación 4</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">Turno Continuo Diurno<br><span style="font-weight:400; color:#627d98;">(2 marcaciones al día)</span></td>
          <td><strong>1. Entrada</strong><br>Al iniciar la jornada</td>
          <td><strong>2. Salida Final</strong><br>Al terminar el turno</td>
          <td style="color:#94a3b8;">No aplica</td>
          <td style="color:#94a3b8;">No aplica</td>
        </tr>
        <tr>
          <td class="td-bold">Turno Nocturno 24/7<br><span style="font-weight:400; color:#627d98;">(Cruza medianoche)</span></td>
          <td><strong>1. Entrada Nocturna</strong><br>Ej. 11:00 PM (Día 1)</td>
          <td><strong>2. Salida Matutina</strong><br>Ej. 07:00 AM (Día 2)</td>
          <td style="color:#94a3b8;">No aplica</td>
          <td style="color:#94a3b8;">No aplica</td>
        </tr>
        <tr>
          <td class="td-bold">Turno Partido (2 Tramos)<br><span style="font-weight:400; color:#627d98;">(4 marcaciones al día)</span></td>
          <td><strong>1. Entrada (T1)</strong><br>Inicio del 1.er tramo</td>
          <td><strong>2. Salida a Receso (T1)</strong><br>Corte / refrigerio</td>
          <td><strong>3. Retorno (T2)</strong><br>Inicio del 2.º tramo</td>
          <td><strong>4. Salida Final (T2)</strong><br>Cierre de jornada</td>
        </tr>
      </tbody>
    </table>

    <div class="callout-lime">
      <div class="callout-title">¿Cómo sabe el Kiosco qué marcación toca registrar?</div>
      <div class="callout-text">
        El colaborador <strong>no tiene que elegir botones</strong> de "Entrada" o "Salida" en el Kiosco: al presentar su QR, NFC o DNI, Presenxa identifica automáticamente en qué paso de su turno se encuentra (1.ª, 2.ª, 3.ª o 4.ª marcación) y la registra en el casillero correcto.
      </div>
    </div>
  </div>
  {page_footer(18)}
</section>

<!-- ==================== PAGE 19: 20 GUÍAS PASO A PASO HOTEL ITALIA ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("20", "GUÍAS PRÁCTICAS HOTEL ITALIA", "Casos reales paso a paso", "Seis procedimientos operativos diseñados específicamente para el día a día de Hotel Italia.", ["Admin", "Supervisor"], "sec-20")}

    <div class="grid-2">
      <div class="card">
        <div class="card-title">A. Gestionar un Turno Nocturno (23:00 a 07:00)</div>
        <div class="step-list">
          <div class="step-item"><span class="step-circle">1</span><span>En <strong>Horarios</strong>, crea el turno continuo con Entrada <code>23:00</code> y Salida <code>07:00</code>. El sistema activará el modo nocturno automáticamente.</span></div>
          <div class="step-item"><span class="step-circle">2</span><span>Cuando el recepcionista o vigilante marque a las 23:00 del lunes, su asistencia aparecerá en la fecha <strong>lunes</strong> como <code>Turno en curso</code>.</span></div>
          <div class="step-item"><span class="step-circle">3</span><span>Al marcar su salida el martes a las 07:00 AM, el sistema cerrará el registro del lunes calculando sus 8 horas completas.</span></div>
          <div class="step-item"><span class="step-circle">4</span><span>El cierre automático EOD se ejecuta a las <strong>10:00 AM del día siguiente</strong> para nunca cortar un turno nocturno a medianoche.</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">B. Operar un Turno Partido (Cocina / Pisos)</div>
        <div class="step-list">
          <div class="step-item"><span class="step-circle">1</span><span>En <strong>Horarios › Nuevo Horario</strong>, elige <strong>Jornada Partida</strong> y define el Tramo 1 (ej. 07:00–11:00) y el Tramo 2 (ej. 16:00–20:00).</span></div>
          <div class="step-item"><span class="step-circle">2</span><span>El colaborador marca <strong>4 veces</strong> en el Kiosco con su mismo QR o NFC: al llegar, al salir al corte, al regresar por la tarde y al retirarse.</span></div>
          <div class="step-item"><span class="step-circle">3</span><span>En <strong>Asistencias</strong> verás desglosados ambos tramos (<code>T1</code> y <code>T2</code>) y si hubo tardanza en alguno de ellos.</span></div>
          <div class="step-item"><span class="step-circle">4</span><span>Si olvidó marcar una salida intermedia, usa <strong>Ajustar registro</strong> (ícono lápiz) para completar la hora del Tramo 1 o Tramo 2.</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">C. Validar una marcación manual por DNI con foto</div>
        <div class="step-list">
          <div class="step-item"><span class="step-circle">1</span><span>En el <strong>Command Center</strong> verás una alerta superior, o en <strong>Asistencias</strong> una fila ámbar con el estado <code>VALIDAR DNI</code>.</span></div>
          <div class="step-item"><span class="step-circle">2</span><span>Haz clic en la alerta o revisa la captura fotográfica tomada por la cámara del Kiosco al momento de digitar el DNI.</span></div>
          <div class="step-item"><span class="step-circle">3</span><span>Si reconoces al colaborador en recepción/puerta, pulsa el botón verde <strong>✔ Aprobar Asistencia</strong>.</span></div>
          <div class="step-item"><span class="step-circle">4</span><span>Si fue un intento indebido por otra persona, pulsa el botón rojo <strong>✖ Rechazar</strong> (quedará registrado en Auditoría).</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">D. Justificar falta/tardanza y emitir Certificado</div>
        <div class="step-list">
          <div class="step-item"><span class="step-circle">1</span><span>En <strong>Asistencias</strong>, ubica la fila con <code>TARDANZA</code>, <code>AUSENTE</code> o <code>INCOMPLETO</code> y pulsa el botón celeste <strong>Justificar</strong> (ícono escudo).</span></div>
          <div class="step-item"><span class="step-circle">2</span><span>Selecciona la categoría del catálogo (ej. <em>Atención médica</em> u <em>Olvido de salida</em>), redacta el detalle y adjunta el sustento.</span></div>
          <div class="step-item"><span class="step-circle">3</span><span>Guarda la justificación y pulsa <strong>Ver Constancia / Imprimir Certificado</strong> dentro del mismo modal.</span></div>
          <div class="step-item"><span class="step-circle">4</span><span>Imprime el acta membretada de Hotel Italia o descárgala en PDF; el colaborador también podrá verla en su Portal Móvil.</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">E. Aprobar Horas Extras y exportar Pre-Planilla</div>
        <div class="step-list">
          <div class="step-item"><span class="step-circle">1</span><span>En <strong>Asistencias</strong>, revisa los registros que muestran la etiqueta ámbar <code>+Xh Ym H.E. (Pend.)</code> bajo la hora de salida.</span></div>
          <div class="step-item"><span class="step-circle">2</span><span>Abre el menú de tres puntos (<code>⋮</code>) de esa fila y selecciona <strong>Aprobar Horas Extras</strong> (cambiará a verde <code>✓</code>).</span></div>
          <div class="step-item"><span class="step-circle">3</span><span>A fin de mes o quincena, entra a <strong>Centro de Reportes</strong> y selecciona el periodo correspondiente.</span></div>
          <div class="step-item"><span class="step-circle">4</span><span>Pulsa <strong>Exportar › Tareo / Pre-Planilla (.xlsx)</strong> para obtener la sábana contable con días efectivos y horas extras aprobadas.</span></div>
        </div>
      </div>

      <div class="card">
        <div class="card-title">F. Reprogramar turnos por evento o fin de semana</div>
        <div class="step-list">
          <div class="step-item"><span class="step-circle">1</span><span><strong>Si es para un grupo en una fecha:</strong> ve a <strong>Colaboradores</strong>, marca sus casillas y pulsa <strong>Excepción</strong> en la barra inferior.</span></div>
          <div class="step-item"><span class="step-circle">2</span><span>Elige la fecha del evento y asígnales el turno especial o día de descanso a todos en un solo clic.</span></div>
          <div class="step-item"><span class="step-circle">3</span><span><strong>Si armas el rol de toda la semana:</strong> entra a <strong>Horarios › Matriz de rotación</strong>.</span></div>
          <div class="step-item"><span class="step-circle">4</span><span>Haz clic celda por celda (persona y día) para ajustar los turnos y descansos de los 7 días de la semana.</span></div>
        </div>
      </div>
    </div>
  </div>
  {page_footer(19)}
</section>

<!-- ==================== PAGE 20: 21 SOLUCIÓN DE PROBLEMAS (TROUBLESHOOTING) ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("21", "SOPORTE Y OPERACIÓN", "Solución de problemas frecuentes", "Guía rápida de diagnóstico y respuesta inmediata ante situaciones comunes en recepción, celulares o red.", ["Todos"], "sec-21")}

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 28%;">Situación / Síntoma</th>
          <th style="width: 28%;">Causa más probable</th>
          <th style="width: 44%;">Solución paso a paso</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td class="td-bold">El colaborador muestra su QR en el celular y el Kiosco dice "Código inválido o expirado"</td>
          <td>El colaborador mostró una <strong>captura de pantalla</strong> antigua o la hora de su teléfono está desconfigurada.</td>
          <td>1. Pídele que abra directamente el <strong>Portal del Colaborador (/app)</strong> en vivo.<br>2. Que toque el botón <strong>Regenerar código QR seguro</strong> y active la hora automática en su celular.</td>
        </tr>
        <tr>
          <td class="td-bold">La cámara del Kiosco tarda en leer el QR o se ve desenfocada</td>
          <td>Brillo bajo en el celular del trabajador, lente sucio o cámara trasera activa en lugar de la frontal.</td>
          <td>1. En el Kiosco, toca el botón <strong>Re-enfocar (AF)</strong> o cambia de cámara.<br>2. Pide al trabajador que toque su QR en el celular para abrir el <strong>modo zoom de alto contraste</strong>.</td>
        </tr>
        <tr>
          <td class="td-bold">Se cortó el internet / Wi-Fi en la recepción del hotel</td>
          <td>Caída temporal del proveedor de internet o del router local.</td>
          <td><strong>No detengas la marcación:</strong> el Kiosco pasa automáticamente a <strong>Modo Offline Local</strong> y guarda cada marcación en memoria. Cuando vuelva el Wi-Fi, subirá todo el lote solo.</td>
        </tr>
        <tr>
          <td class="td-bold">El Kiosco pide vinculación o muestra error de autorización API</td>
          <td>Se borraron los datos del navegador de la tablet o un Admin rotó la Clave API del terminal.</td>
          <td>1. En el panel web, entra a <strong>Red de Kiosks</strong> y pulsa <strong>Ver QR de Emparejamiento (Fast-Pair)</strong>.<br>2. En la tablet, abre <strong>Ajustes</strong> (engrane superior) y escanea el QR para revincularla en 2 segundos.</td>
        </tr>
        <tr>
          <td class="td-bold">La tarjeta o llavero NFC no registra al acercarlo a la tablet</td>
          <td>El lector USB NFC se desconectó, el navegador perdió el foco o la tarjeta aún no está asociada al usuario.</td>
          <td>1. Verifica que el lector esté conectado y toca una vez el fondo de la pantalla del Kiosco.<br>2. En <strong>Colaboradores › Editar</strong>, comprueba que el campo <strong>UID NFC</strong> tenga el código del llavero.</td>
        </tr>
        <tr>
          <td class="td-bold">Un trabajador olvidó su celular y su fotocheck físico al ingresar</td>
          <td>Olvido puntual de credencial de acceso.</td>
          <td>1. Que toque <strong>Marcar con DNI</strong> en el Kiosco y digite sus 8 dígitos mirando a la cámara.<br>2. El Supervisor/Admin aprueba luego el registro <code>VALIDAR DNI</code> en <strong>Asistencias</strong> revisando su foto.</td>
        </tr>
        <tr>
          <td class="td-bold">Un colaborador olvidó su contraseña o bloqueó su cuenta por 5 intentos</td>
          <td>Intentos fallidos de contraseña en el login.</td>
          <td>1. Si se bloqueó, el bloqueo dura solo <strong>5 minutos</strong>.<br>2. Si olvidó la clave, un Admin entra a <strong>Colaboradores</strong>, pulsa <strong>Restablecer Contraseña</strong> (ícono llave) y le envía la clave temporal.</td>
        </tr>
        <tr>
          <td class="td-bold">Un recepcionista de turno noche (23:00–07:00) aún figura "En turno" a las 00:30 AM</td>
          <td>Comportamiento normal de operación hotelera 24/7.</td>
          <td>No es un error: los turnos que cruzan la medianoche permanecen abiertos en su fecha de inicio hasta que marque su salida a las 07:00 AM (el cierre EOD corre recién a las 10:00 AM).</td>
        </tr>
        <tr>
          <td class="td-bold">El colaborador cambió de celular o la marcación móvil le pide selfie de contingencia</td>
          <td>El teléfono actual no coincide con el dispositivo vinculado, otro usuario marcó con ese equipo en las últimas 12h o el GPS está fuera de geocerca.</td>
          <td>1. El colaborador puede completar la marcación tomando la <strong>selfie en vivo</strong> (no pierde su hora de llegada).<br>2. El Admin/Supervisor revisa en <strong>Asistencias</strong> y, si cambió de equipo, pulsa <strong>Desvincular dispositivo</strong> en <strong>Colaboradores</strong>.</td>
        </tr>
      </tbody>
    </table>

    <div class="callout-lime">
      <div class="callout-title">¿Necesitas asistencia técnica directa?</div>
      <div class="callout-text">
        Si eres <strong>Administrador</strong> de Hotel Italia, utiliza en cualquier momento el botón <strong>Soporte WhatsApp</strong> ubicado en la parte inferior del menú lateral izquierdo o dentro del menú de tu perfil en la barra superior para comunicarte directamente con el equipo de soporte de Presenxa.
      </div>
    </div>
  </div>
  {page_footer(20)}
</section>

<!-- ==================== PAGE 21: 22 REFERENCIA RÁPIDA Y ALCANCE ==================== -->
<section class="page">
  {page_header()}
  <div class="page-body">
    {section_banner("22", "REFERENCIA", "Referencia rápida y Notas de alcance", "Tabla maestra de consulta inmediata: qué necesitas resolver, a qué módulo ir y cuál es el botón exacto.", ["Todos"], "sec-22")}

    <table class="doc-table">
      <thead>
        <tr>
          <th style="width: 34%;">Necesito...</th>
          <th style="width: 24%;">Voy al módulo...</th>
          <th style="width: 42%;">Acción principal paso a paso</th>
        </tr>
      </thead>
      <tbody>
        <tr><td class="td-bold">Ver quién ya llegó hoy al hotel</td><td>Command Center</td><td>Revisar tarjetas KPI y el Stream de marcaciones en vivo</td></tr>
        <tr><td class="td-bold">Aprobar a quien marcó con DNI</td><td>Asistencias &amp; Turnos</td><td>Ubicar fila <code>VALIDAR DNI</code> › Revisar foto › <strong>✔ Aprobar Asistencia</strong></td></tr>
        <tr><td class="td-bold">Justificar falta/tardanza con acta</td><td>Asistencias &amp; Turnos</td><td>Botón <strong>Justificar</strong> › Elegir motivo y adjunto › <strong>Imprimir Certificado</strong></td></tr>
        <tr><td class="td-bold">Aprobar Horas Extras (+H.E.)</td><td>Asistencias &amp; Turnos</td><td>Menú <code>⋮</code> en fila con <code>+H.E. (Pend.)</code> › <strong>Aprobar Horas Extras</strong></td></tr>
        <tr><td class="td-bold">Corregir una entrada o salida</td><td>Asistencias &amp; Turnos</td><td>Botón <strong>Ajustar registro</strong> › Editar Tramo 1 / Tramo 2 › Guardar</td></tr>
        <tr><td class="td-bold">Aprobar o rechazar vacaciones</td><td>Permisos &amp; Ausencias</td><td>Revisar sustento › Pulsar <strong>✔ Aprobar</strong> o <strong>✖ Rechazar</strong> (con motivo)</td></tr>
        <tr><td class="td-bold">Ver o ajustar saldo de vacaciones</td><td>Permisos &amp; Ausencias</td><td>Conmutar a <strong>Kardex Vacacional</strong> › Botón <strong>Ajustar</strong> en la fila</td></tr>
        <tr><td class="td-bold">Crear un nuevo trabajador</td><td>Colaboradores</td><td><strong>Nuevo Usuario</strong> › Completar datos, sede, área y turno › Guardar</td></tr>
        <tr><td class="td-bold">Restablecer clave de un trabajador</td><td>Colaboradores</td><td>Acción <strong>Restablecer Contraseña</strong> en la fila › Copiar clave temporal</td></tr>
        <tr><td class="td-bold">Imprimir fotochecks en hoja A4 o PVC</td><td>Colaboradores</td><td>Marcar casillas › Barra inferior <strong>Credenciales</strong> › Elegir A4 o PVC › Imprimir</td></tr>
        <tr><td class="td-bold">Cambiar turno a varios por 1 día</td><td>Colaboradores</td><td>Marcar casillas › Barra inferior <strong>Excepción</strong> › Elegir fecha y turno</td></tr>
        <tr><td class="td-bold">Armar el rol semanal de 7 días</td><td>Horarios › Matriz</td><td>Entrar a <strong>Matriz de rotación</strong> › Clic en celda (persona/día) › Cambiar turno</td></tr>
        <tr><td class="td-bold">Vincular una tablet de recepción</td><td>Red de Kiosks</td><td><strong>Ver QR de Emparejamiento (Fast-Pair)</strong> › Escanear desde Ajustes del Kiosco</td></tr>
        <tr><td class="td-bold">Descargar Pre-Planilla contable</td><td>Centro de Reportes</td><td>Elegir mes/rango › <strong>Exportar › Tareo / Pre-Planilla (.xlsx)</strong></td></tr>
        <tr><td class="td-bold">Auditar quién modificó una marcación</td><td>Auditoría de Sistema</td><td>Buscar colaborador o fecha › Pulsar <strong>Ver detalle</strong> (Antes vs. Después)</td></tr>
        <tr><td class="td-bold">Cambiar mi propia contraseña</td><td>Barra Superior / Portal</td><td>Menú de perfil (o ícono de llave en móvil) › <strong>Cambiar contraseña</strong></td></tr>
      </tbody>
    </table>

    <div class="grid-2" style="margin-top: 2px;">
      <div class="card">
        <div class="card-title">Alcance de esta guía oficial</div>
        <p>Este manual documenta íntegramente las pantallas, flujos, validaciones, reportes y herramientas operativas de <strong>Presenxa v3.1 para Hotel Italia</strong> en sus tres entornos (Panel Administrativo, Portal Móvil del Colaborador y PWA Terminal Kiosk).</p>
      </div>
      <div class="card">
        <div class="card-title">Uso recomendado del documento</div>
        <p>Diseñado como material oficial de <strong>inducción de nuevos supervisores y administradores</strong>, consulta rápida en recepción/RR. HH. y respaldo de procedimientos para auditorías internas de Hotel Italia.</p>
      </div>
    </div>
  </div>
  {page_footer(21)}
</section>

<!-- ==================== PAGE 22: CONTRAPORTADA ==================== -->
<section class="page page-cover" style="justify-content: center; align-items: center; text-align: center;">
  <svg style="position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; opacity: 0.9;" viewBox="0 0 600 840" fill="none" xmlns="http://www.w3.org/2000/svg">
    <circle cx="300" cy="400" r="290" stroke="#17385a" stroke-width="1.2"/>
    <circle cx="300" cy="400" r="220" stroke="#17385a" stroke-width="1.2"/>
    <circle cx="300" cy="400" r="150" stroke="#1e3a5f" stroke-width="1.2"/>
    <circle cx="300" cy="400" r="85" stroke="#243b53" stroke-width="1.2"/>
  </svg>

  <div style="position: relative; z-index: 2; display: flex; flex-direction: column; align-items: center; max-width: 150mm;">
    <div style="width: 72px; height: 72px; color: #ffffff; margin-bottom: 16px;">
      {PRESENXA_ICON_SVG}
    </div>
    <div style="height: 36px; color: #ffffff; margin-bottom: 26px;">
      {PRESENXA_WORDMARK_SVG}
    </div>

    <div style="width: 36px; height: 4px; border-radius: 2px; background: #a3e635; margin-bottom: 16px;"></div>

    <p style="font-size: 9.2pt; color: #cbd5e1; line-height: 1.6; font-weight: 400;">
      Marcar &nbsp;›&nbsp; Monitorear en vivo &nbsp;›&nbsp; Validar DNI y Horas Extras &nbsp;›&nbsp; Justificar con Constancia &nbsp;›&nbsp;<br>
      Organizar Turnos 24/7 &nbsp;›&nbsp; Controlar Kardex Vacacional &nbsp;›&nbsp; Exportar Pre-Planilla &nbsp;›&nbsp; Auditar
    </p>
  </div>

  <div style="position: absolute; bottom: 16mm; left: 0; right: 0; text-align: center; z-index: 2;">
    <div style="font-size: 8.5pt; color: #9fb3c8; font-weight: 500; margin-bottom: 4px;">Hecha para Hotel Italia</div>
    <div style="font-size: 7.8pt; color: #627d98;">Presenxa &nbsp;|&nbsp; Guía de usuario v3.1 &nbsp;|&nbsp; Noviembre 2026</div>
  </div>
</section>

</body>
</html>
"""

html_file = SCRATCH_DIR / "manual_v3_1.html"
html_file.write_text(HTML_CONTENT, encoding="utf-8")
print("Wrote HTML to:", html_file)

raw_pdf = SCRATCH_DIR / "manual_v3_1_raw.pdf"
chrome_path = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
if not os.path.exists(chrome_path):
    chrome_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

cmd = [
    chrome_path,
    "--headless",
    "--disable-gpu",
    "--no-pdf-header-footer",
    f"--print-to-pdf={raw_pdf}",
    html_file.as_uri(),
]
print("Running Chrome headless...")
subprocess.run(cmd, check=True)

doc = pymupdf.open(str(raw_pdf))
print("Generated pages:", len(doc))

toc = [
    [1, "01  Qué es Presenxa", 3],
    [1, "02  Ingresar al sistema y Contraseñas", 4],
    [1, "03  Moverte por el panel y Soporte", 4],
    [1, "04  Roles y permisos en Hotel Italia", 5],
    [1, "05  Command Center", 6],
    [1, "06  Asistencias & Turnos (Control Diario)", 7],
    [1, "06.B  Justificaciones, Certificados y Tareas", 8],
    [1, "07  Permisos, Ausencias y Kardex Vacacional", 9],
    [1, "08  Colaboradores (Padrón y Credenciales)", 10],
    [1, "08.B  Acciones en Lote, Fotochecks e Importación", 11],
    [1, "09  Sedes & Zonas", 12],
    [1, "10  Departamentos y Áreas", 12],
    [1, "11  Horarios, Turnos 24/7 y Matriz Semanal", 13],
    [1, "12  Gestor de Feriados", 14],
    [1, "13  Red de Kiosks y Diagnóstico en Vivo", 14],
    [1, "14  Centro de Reportes y Pre-Planilla", 15],
    [1, "15  Auditoría de Sistema", 16],
    [1, "16  Configuración Segura", 16],
    [1, "17  Portal del Colaborador (/app)", 17],
    [1, "18  Kiosco de Marcación (/kiosk)", 17],
    [1, "19  Estados de asistencia y Ciclo de marcación", 18],
    [1, "20  Casos reales paso a paso en Hotel Italia", 19],
    [1, "21  Solución de problemas frecuentes", 20],
    [1, "22  Referencia rápida y Notas de alcance", 21],
]
doc.set_toc(toc)
doc.set_metadata({
    "title": "Presenxa — Guía de usuario (Edición Definitiva v3.1 · Hotel Italia)",
    "author": "Presenxa",
    "subject": "Manual de Uso y Operación para Administradores, Supervisores y Colaboradores de Hotel Italia",
    "creator": "Presenxa Documentation Engine v3.1",
})

target_1 = DOCS_DIR / "Presenxa_Guia_de_Usuario_Definitiva.pdf"
doc.save(str(target_1), garbage=4, deflate=True)
doc.close()

print(f"Saved {target_1} ({target_1.stat().st_size // 1024} KB)")
