!/bin/bash

# ffmpeg \
#   -re \
#   -stream_loop -1 \
#   -i sample.mp4 \
#   -an \
#   -c:v libx264 \
#   -profile:v baseline \
#   -level 3.0 \
#   -pix_fmt yuv420p \
#   -preset veryfast \
#   -tune zerolatency \
#   -rtsp_transport tcp \
#   -f rtsp \
#   rtsp://127.0.0.1:8554/mockcam
  

ffmpeg \
  -rtsp_transport tcp \
  -fflags nobuffer \
  -flags low_delay \
  -analyzeduration 1000000 \
  -probesize 1000000 \
  -i "rtsp://admin:cctv%40123@192.168.1.135:554/cam/realmonitor?channel=1&subtype=1" \
  -an \
  -c:v libx264 \
  -profile:v baseline \
  -level 3.0 \
  -pix_fmt yuv420p \
  -preset veryfast \
  -tune zerolatency \
  -r 15 \
  -g 15 \
  -keyint_min 15 \
  -forced-idr 1 \
  -x264-params "repeat-headers=1" \
  -f rtp \
  rtp://127.0.0.1:5004













