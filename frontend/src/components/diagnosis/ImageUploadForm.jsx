import { useEffect, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Alert, Box, Button, ButtonBase, Typography } from "@mui/material";
import UploadFileOutlinedIcon from "@mui/icons-material/UploadFileOutlined";
import { formatBytes } from "../../utils/chat";
import { colors, radius, type } from "../../theme/tokens";

// What the diagnosis server accepts (DICOM is not supported; export a PNG or JPG instead).
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 10 * 1024 * 1024;
const LABELS = { mri: "MRI", ct: "CT", xray: "X-ray" };

function problemWith(file) {
  if (!ACCEPTED.includes(file.type)) return "Choose a JPG, PNG or WebP image. DICOM files are not supported yet: export the scan as PNG or JPG.";
  if (file.size > MAX_BYTES) return "The image is larger than 10 MB. Export a smaller copy and try again.";
  return "";
}

/** One scan image: drop it, or choose it with the mouse or keyboard. */
function ImageUploadForm({ modality, imageFile, onChange }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const label = LABELS[modality?.toLowerCase()] || "scan";
  const input = useRef(null);
  const openPicker = () => input.current?.click();

  useEffect(() => {
    if (!imageFile) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(imageFile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const choose = (file) => {
    if (!file) return;
    const problem = problemWith(file);
    setError(problem);
    if (!problem) onChange(file);
  };

  // A real button opens this hidden input, so Enter and Space work as well as a click.
  const picker = (
    <input
      ref={input}
      type="file"
      hidden
      accept={ACCEPTED.join(",")}
      onChange={(e) => {
        choose(e.target.files[0]);
        e.target.value = ""; // allow choosing the same file again
      }}
    />
  );

  return (
    <Box>
      <Typography component="h2" sx={{ fontWeight: 700, color: colors.ink }}>
        Your {label} image
      </Typography>
      <Typography sx={{ color: colors.muted, fontSize: type.sm, mb: 1.5 }}>
        One image, as JPG, PNG or WebP, up to 10 MB.
      </Typography>

      {imageFile && preview ? (
        <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap", p: 1.5, border: `1px solid ${colors.line}`, borderRadius: `${radius.panel}px`, backgroundColor: colors.paper }}>
          <Box component="img" src={preview} alt={`Selected ${label} image`} sx={{ width: 160, height: 160, objectFit: "contain", backgroundColor: colors.ink, borderRadius: `${radius.control}px` }} />
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography sx={{ fontWeight: 700, color: colors.ink, overflowWrap: "anywhere" }}>{imageFile.name}</Typography>
            <Typography sx={{ fontSize: type.sm, color: colors.muted }}>{formatBytes(imageFile.size)}</Typography>
            <Box sx={{ display: "flex", gap: 1, mt: 1, flexWrap: "wrap" }}>
              <Button variant="outlined" size="small" onClick={openPicker}>
                Choose a different image
              </Button>
              <Button size="small" onClick={() => { onChange(null); setError(""); }} sx={{ color: colors.risk }}>
                Remove image
              </Button>
            </Box>
          </Box>
        </Box>
      ) : (
        <ButtonBase
          onClick={openPicker}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); choose(e.dataTransfer.files[0]); }}
          sx={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 1,
            py: 5,
            px: 2,
            textAlign: "center",
            border: `1.5px dashed ${dragging ? colors.primary : colors.fieldBorder}`,
            borderRadius: `${radius.panel}px`,
            backgroundColor: dragging ? colors.primarySoft : colors.paper,
            "&:hover": { backgroundColor: colors.primarySoft, borderColor: colors.primary },
            "&.Mui-focusVisible": { outline: `3px solid ${colors.primary}`, outlineOffset: 2 },
          }}
        >
          <UploadFileOutlinedIcon sx={{ fontSize: 36, color: colors.primary }} aria-hidden="true" />
          <Typography sx={{ fontWeight: 700, color: colors.ink }}>Choose an image</Typography>
          <Typography sx={{ fontSize: type.sm, color: colors.muted }}>or drop it here</Typography>
        </ButtonBase>
      )}
      {picker}

      {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
    </Box>
  );
}

ImageUploadForm.propTypes = {
  modality: PropTypes.string,
  imageFile: PropTypes.object,
  onChange: PropTypes.func.isRequired,
};

export default ImageUploadForm;
