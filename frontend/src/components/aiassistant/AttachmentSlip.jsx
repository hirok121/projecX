import PropTypes from "prop-types";
import { Box, IconButton, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { formatBytes } from "../../utils/chat";
import { colors, radius, type } from "../../theme/tokens";

/** An attached report or scan: thumbnail (when we still have it), name, kind and size. */
function AttachmentSlip({ name, contentType, size, preview, onRemove }) {
  const isPdf = contentType === "application/pdf" || /\.pdf$/i.test(name);
  const Icon = isPdf ? PictureAsPdfOutlinedIcon : ImageOutlinedIcon;
  const facts = [isPdf ? "PDF" : "Image", size ? formatBytes(size) : ""].filter(Boolean).join(", ");

  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1, maxWidth: "100%", p: 0.75, pr: onRemove ? 0.5 : 1.25, backgroundColor: colors.paper, border: `1px solid ${colors.line}`, borderRadius: `${radius.control}px` }}>
      {preview ? (
        <Box component="img" src={preview} alt="" sx={{ width: 40, height: 40, objectFit: "cover", borderRadius: "4px", flexShrink: 0 }} />
      ) : (
        <Box sx={{ width: 40, height: 40, display: "grid", placeItems: "center", backgroundColor: colors.primarySoft, borderRadius: "4px", flexShrink: 0 }}>
          <Icon sx={{ color: colors.primary, fontSize: 22 }} />
        </Box>
      )}
      <Box sx={{ minWidth: 0, textAlign: "left" }}>
        <Typography noWrap title={name} sx={{ fontSize: type.sm, fontWeight: 700, color: colors.ink, maxWidth: 220 }}>
          {name}
        </Typography>
        <Typography sx={{ fontSize: type.xs, color: colors.muted }}>{facts}</Typography>
      </Box>
      {onRemove && (
        <IconButton size="small" onClick={onRemove} aria-label={`Remove ${name}`}>
          <CloseIcon fontSize="small" />
        </IconButton>
      )}
    </Box>
  );
}

AttachmentSlip.propTypes = {
  name: PropTypes.string.isRequired,
  contentType: PropTypes.string,
  size: PropTypes.number,
  preview: PropTypes.string,
  onRemove: PropTypes.func,
};

export default AttachmentSlip;
