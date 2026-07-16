import { Img, staticFile } from "remotion";

export const Logo: React.FC<{ width?: number; opacity?: number }> = ({
  width = 600,
  opacity = 1,
}) => {
  return (
    <Img
      src={staticFile("assets/workzone-logo.png")}
      style={{
        width,
        height: "auto",
        opacity,
        filter: "drop-shadow(0 0 40px rgba(120, 200, 255, 0.4))",
      }}
    />
  );
};
