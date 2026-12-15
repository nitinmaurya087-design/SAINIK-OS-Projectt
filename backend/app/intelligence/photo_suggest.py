from typing import Any


def suggest_fault_from_photo_bytes(filename: str, content_type: str, data: bytes) -> dict[str, Any]:
    """
    Advisory photo-based fault suggestion using lightweight byte/filename inspection.
    Never auto-submits; requires mandatory technician approval on the client.
    """
    name_lower = (filename or "").lower()
    size_kb = round(len(data) / 1024, 1)

    if any(k in name_lower for k in ("smoke", "fire", "burn", "leak", "crack")):
        title = "Visual Inspection: Leak / Thermal / Structural Anomaly"
        severity = "high"
        desc = (
            f"Advisory suggestion from photo '{filename}' ({size_kb} KB): "
            "Potential fluid leak, heat damage, or structural crack detected. Technician must verify physically."
        )
    elif any(k in name_lower for k in ("battery", "wire", "cable", "rust")):
        title = "Visual Inspection: Electrical / Corrosion Check"
        severity = "medium"
        desc = (
            f"Advisory suggestion from photo '{filename}' ({size_kb} KB): "
            "Possible terminal corrosion or harness wear. Inspect connectors and voltage."
        )
    else:
        # Lightweight byte entropy/mean inspection (non-destructive)
        sample = data[:4096]
        avg_byte = sum(sample) / len(sample) if sample else 128.0
        severity = "medium" if avg_byte < 95 or avg_byte > 185 else "low"
        title = "Visual Field Inspection — Pending Technician Review"
        desc = (
            f"Advisory photo summary for '{filename}' ({content_type}, {size_kb} KB). "
            "Review image and edit diagnosis before submitting."
        )

    return {
        "suggested_title": title,
        "suggested_severity": severity,
        "suggested_description": desc,
        "requires_technician_approval": True,
        "auto_submitted": False,
        "is_synthetic_demo": True,
    }
