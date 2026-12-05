import { useEffect, useState } from "react";
import PropTypes from "prop-types";
import { Box, Skeleton, Typography } from "@mui/material";
import { diagnosisAPI } from "../../services/diagnosisAPI";
import { isExternal } from "../../utils/files";
import { colors, radius, type } from "../../theme/tokens";

const frame = { maxWidth: 320, width: "100%", borderRadius: `${radius.panel}px` };

/**
 * The scan uploaded with a diagnosis. It is private, so it is fetched with the sign-in token
 * and shown from memory; an <img> pointed straight at the API would be refused.
 */
function ScanImage({ diagnosisId, stored }) {
  const external = isExternal(stored); // saved before images moved to the DeepMed server
  const [src, setSrc] = useState(external ? stored : null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (external) {
      setSrc(stored);
      return undefined;
    }
    let url = null;
    let cancelled = false;
    setSrc(null);
    diagnosisAPI
      .getImage(diagnosisId)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setSrc(url);
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [diagnosisId, stored, external]);

  if (failed) {
    return (
      <Typography sx={{ color: colors.muted, fontSize: type.sm }}>
        The image couldn&apos;t be loaded. Reload the page to try again.
      </Typography>
    );
  }
  if (!src) return <Skeleton variant="rectangular" height={240} sx={frame} />;
  return (
    <Box
      component="img"
      src={src}
      alt="Uploaded scan"
      onError={() => setFailed(true)}
      sx={{ ...frame, border: `1px solid ${colors.line}`, backgroundColor: colors.paper }}
    />
  );
}

ScanImage.propTypes = {
  diagnosisId: PropTypes.oneOfType([PropTypes.number, PropTypes.string]).isRequired,
  stored: PropTypes.string.isRequired,
};

export default ScanImage;
