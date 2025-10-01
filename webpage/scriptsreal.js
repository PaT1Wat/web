document.addEventListener('DOMContentLoaded', function() {
  const startBtn = document.getElementById('Start');
  const stopBtn = document.getElementById('Stop');
  const switchCameraBtn = document.getElementById('switchCamera');
  const toggleDetectionBtn = document.getElementById('toggleDetection');
  const downloadBtn = document.getElementById('download');
  const logAllBtn = document.getElementById('Logall');
  const logCBtn = document.getElementById('logC');
  const logSBtn = document.getElementById('logS');
  const logNCBtn = document.getElementById('logNC');
  const videoPlayer = document.getElementById('videoPlayer');
  const logList = document.getElementById('log-list');
  const currentCameraLabel = document.getElementById('currentCamera');

  let logs = [];
  let stream = null; // ไว้เก็บ MediaStream จากกล้อง
  let availableCameras = []; // เก็บรายการกล้องที่มีอยู่
  let currentCameraIndex = 0; // index ของกล้องปัจจุบัน
  let isDetecting = false; // สถานะการตรวจจับ
  let detectionInterval = null; // interval สำหรับการตรวจจับ
  const SERVER_URL = 'http://localhost:8000'; // URL ของ server

  // ✅ ฟังก์ชันค้นหากล้องที่มีอยู่
  async function getCameraDevices() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      availableCameras = devices.filter(device => device.kind === 'videoinput');
      console.log('พบกล้อง:', availableCameras);
      
      // อัปเดต label ของกล้องปัจจุบัน
      if (availableCameras.length > 0) {
        updateCameraLabel();
      } else {
        currentCameraLabel.textContent = 'กล้อง: ไม่พบกล้อง';
      }
      
      return availableCameras;
    } catch (err) {
      console.error('ไม่สามารถดึงรายการกล้องได้:', err);
      return [];
    }
  }

  // ✅ อัปเดต label แสดงกล้องปัจจุบัน
  function updateCameraLabel() {
    if (availableCameras.length > 0) {
      const currentCamera = availableCameras[currentCameraIndex];
      let cameraName = currentCamera.label || `กล้อง ${currentCameraIndex + 1}`;
      
      // ตรวจสอบว่าเป็น Nubwo NWC-500 หรือไม่
      if (cameraName.toLowerCase().includes('nubwo') || 
          cameraName.toLowerCase().includes('nwc-500') ||
          cameraName.toLowerCase().includes('nwc500')) {
        cameraName = 'Nubwo NWC-500 Webcam';
      } else if (cameraName.toLowerCase().includes('integrated') || 
                 cameraName.toLowerCase().includes('built-in')) {
        cameraName = 'กล้องในตัวคอมพิวเตอร์';
      }
      
      const status = isDetecting ? ' (กำลังตรวจจับ)' : '';
      currentCameraLabel.textContent = `กล้อง: ${cameraName} (${currentCameraIndex + 1}/${availableCameras.length})${status}`;
    }
  }

  // ✅ ฟังก์ชันจับภาพจากวิดีโอ
  function captureFrame() {
    if (!videoPlayer.videoWidth || !videoPlayer.videoHeight) {
      return null;
    }

    const canvas = document.createElement('canvas');
    canvas.width = videoPlayer.videoWidth;
    canvas.height = videoPlayer.videoHeight;
    
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoPlayer, 0, 0);
    
    return canvas.toDataURL('image/jpeg', 0.8);
  }

  // ✅ ส่งเฟรมไปยัง server สำหรับการตรวจจับ
  async function detectCurrentFrame() {
    if (!stream || !videoPlayer.srcObject) {
      return;
    }

    try {
      const frameDataUrl = captureFrame();
      if (!frameDataUrl) {
        return;
      }

      // แปลง data URL เป็น blob
      const response = await fetch(frameDataUrl);
      const blob = await response.blob();

      // สร้าง FormData และส่งไปยัง server
      const formData = new FormData();
      formData.append('file', blob, 'frame.jpg');

      const detectionResponse = await fetch(`${SERVER_URL}/detect-frame`, {
        method: 'POST',
        body: formData
      });

      if (detectionResponse.ok) {
        const result = await detectionResponse.json();
        
        // ประมวลผลการตรวจจับ
        if (result.success) {
          const timestamp = new Date().toLocaleTimeString();
          
          if (result.fraud_detected) {
            // แสดงรายละเอียดการโกง
            const fraudDetails = result.detections
              .filter(d => d.action_type === 'fraud')
              .map(d => d.thai_name || d.class)
              .join(', ');
            addLog('fraud', `🚨 ตรวจพบการทุจริต: ${fraudDetails} (ความมั่นใจ: ${result.detections.filter(d => d.action_type === 'fraud')[0]?.confidence}%)`);
          } else if (result.suspicious_detected) {
            // แสดงกิจกรรมต้องสงสัย
            const suspiciousDetails = result.detections
              .filter(d => d.action_type === 'suspicious')
              .map(d => d.thai_name || d.class)
              .join(', ');
            addLog('suspicious', `⚠️ พฤติกรรมต้องสงสัย: ${suspiciousDetails}`);
          } else if (result.total_detections > 0) {
            // แสดงกิจกรรมปกติ
            const normalDetails = result.detections
              .map(d => d.thai_name || d.class)
              .join(', ');
            addLog('normal', `✅ กิจกรรมปกติ: ${normalDetails}`);
          }
          
          // แสดงข้อมูลเพิ่มเติมถ้ามีการตรวจจับ
          if (result.total_detections > 0) {
            console.log(`[${timestamp}] Detection Time: ${result.detection_time_ms}ms, Risk: ${result.overall_risk}, Score: ${result.risk_score}`);
          }
        }
      }
    } catch (error) {
      console.error('การตรวจจับล้มเหลว:', error);
      // ไม่แสดง error ใน UI เพื่อไม่ให้รบกวนผู้ใช้
    }
  }

  // ✅ เริ่มการตรวจจับแบบเรียลไทม์
  function startDetection() {
    if (isDetecting) return;
    
    isDetecting = true;
    updateCameraLabel();
    
    // ตรวจจับทุก 2 วินาที
    detectionInterval = setInterval(detectCurrentFrame, 2000);
    addLog('normal', 'เริ่มการตรวจจับแบบเรียลไทม์');
  }

  // ✅ หยุดการตรวจจับแบบเรียลไทม์
  function stopDetection() {
    if (!isDetecting) return;
    
    isDetecting = false;
    updateCameraLabel();
    
    if (detectionInterval) {
      clearInterval(detectionInterval);
      detectionInterval = null;
    }
    
    addLog('normal', 'หยุดการตรวจจับแบบเรียลไทม์');
  }

  // ✅ สลับสถานะการตรวจจับ
  function toggleDetection() {
    if (!stream) {
      alert('กรุณาเปิดกล้องก่อนเริ่มการตรวจจับ');
      return;
    }

    if (isDetecting) {
      stopDetection();
      toggleDetectionBtn.innerHTML = '<i class="fas fa-eye"></i> เริ่มตรวจจับ';
      toggleDetectionBtn.classList.remove('active');
    } else {
      startDetection();
      toggleDetectionBtn.innerHTML = '<i class="fas fa-eye-slash"></i> หยุดตรวจจับ';
      toggleDetectionBtn.classList.add('active');
    }
  }

  // ✅ เพิ่ม log
  function addLog(type, message) {
    const now = new Date().toLocaleString();
    logs.push({ type, message, time: now });
    renderLogs('all');
    updateSummary();
  }

  // ✅ render log ตาม filter
  function renderLogs(filter) {
    logList.innerHTML = '';
    logs
      .filter(log => filter === 'all' || log.type === filter)
      .forEach(log => {
        const li = document.createElement('li');
        let tagClass, tagText;
        
        switch(log.type) {
          case 'fraud':
            tagClass = 'red';
            tagText = 'ทุจริต';
            break;
          case 'suspicious':
            tagClass = 'orange';
            tagText = 'ต้องสงสัย';
            break;
          default:
            tagClass = 'green';
            tagText = 'ปกติ';
        }
        
        li.innerHTML = `
          <span class="tag ${tagClass}">
            ${tagText}
          </span>
          <span>${log.message}</span>
          <time>${log.time}</time>
        `;
        logList.appendChild(li);
      });
  }

  // ✅ อัปเดตสรุป
  function updateSummary() {
    const total = logs.length;
    const fraud = logs.filter(l => l.type === 'fraud').length;
    const suspicious = logs.filter(l => l.type === 'suspicious').length;
    const normal = logs.filter(l => l.type === 'normal').length;
    const riskRate = total > 0 ? (((fraud + suspicious) / total) * 100).toFixed(2) : 0;

    document.getElementById('totalDetections').textContent = total;
    document.getElementById('fraudEvents').textContent = fraud;
    document.getElementById('suspiciousEvents').textContent = suspicious;
    document.getElementById('normalEvents').textContent = normal;
    document.getElementById('fraudRate').textContent = riskRate + '%';
  }

  // ✅ ฟังก์ชันเปิดกล้อง
  async function startCamera(cameraIndex = null) {
    try {
      // หากไม่ได้ระบุ index ให้ใช้ currentCameraIndex
      if (cameraIndex !== null) {
        currentCameraIndex = cameraIndex;
      }

      // หาก availableCameras ยังว่างเปล่า ให้ค้นหากล้องก่อน
      if (availableCameras.length === 0) {
        await getCameraDevices();
      }

      // ตั้งค่า constraints สำหรับกล้อง
      const constraints = {
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      };

      // หากมีกล้องให้เลือก ให้ระบุ deviceId
      if (availableCameras.length > 0 && availableCameras[currentCameraIndex]) {
        constraints.video.deviceId = { exact: availableCameras[currentCameraIndex].deviceId };
      }

      stream = await navigator.mediaDevices.getUserMedia(constraints);
      videoPlayer.srcObject = stream;
      
      updateCameraLabel();
      addLog('normal', `เปิดกล้อง: ${availableCameras[currentCameraIndex]?.label || 'กล้องเริ่มต้น'}`);
      
      // รีเซ็ตปุ่มตรวจจับ
      toggleDetectionBtn.innerHTML = '<i class="fas fa-eye"></i> เริ่มตรวจจับ';
      toggleDetectionBtn.classList.remove('active');
      
    } catch (err) {
      console.error("ไม่สามารถเข้าถึงกล้องได้ ❌", err);
      
      // หากไม่สามารถเข้าถึงกล้องที่เลือกได้ให้ลองกล้องอื่น
      if (availableCameras.length > 1 && cameraIndex !== null) {
        console.log("ลองใช้กล้องเริ่มต้น...");
        try {
          const defaultConstraints = {
            video: { width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false
          };
          stream = await navigator.mediaDevices.getUserMedia(defaultConstraints);
          videoPlayer.srcObject = stream;
          addLog('normal', 'เปิดกล้องเริ่มต้น');
        } catch (defaultErr) {
          alert("ไม่สามารถเข้าถึงกล้องได้ กรุณาตรวจสอบการอนุญาต");
        }
      } else {
        alert("ไม่สามารถเข้าถึงกล้องได้ กรุณาตรวจสอบการอนุญาต");
      }
    }
  }

  // ✅ ฟังก์ชันปิดกล้อง
  function stopCamera() {
    // หยุดการตรวจจับก่อน
    stopDetection();
    
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      stream = null;
      videoPlayer.srcObject = null;
      currentCameraLabel.textContent = 'กล้อง: ไม่ได้เชื่อมต่อ';
      addLog('normal', 'ปิดกล้องแล้ว');
    }
  }

  // ✅ ฟังก์ชันสลับกล้อง
  async function switchCamera() {
    if (availableCameras.length <= 1) {
      alert('ไม่พบกล้องอื่นสำหรับสลับ กรุณาตรวจสอบการเชื่อมต่อกล้อง');
      return;
    }

    // หยุดการตรวจจับและกล้องปัจจุบัน
    const wasDetecting = isDetecting;
    stopDetection();
    
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
    }

    // เปลี่ยนไปกล้องถัดไป
    currentCameraIndex = (currentCameraIndex + 1) % availableCameras.length;
    
    // เปิดกล้องใหม่
    await startCamera(currentCameraIndex);
    
    const currentCamera = availableCameras[currentCameraIndex];
    addLog('normal', `สลับไปยังกล้อง: ${currentCamera?.label || `กล้อง ${currentCameraIndex + 1}`}`);
  }

  // ปุ่ม Start
  startBtn.addEventListener('click', startCamera);

  // ปุ่ม Stop
  stopBtn.addEventListener('click', stopCamera);

  // ปุ่ม Switch Camera
  switchCameraBtn.addEventListener('click', switchCamera);

  // ปุ่ม Toggle Detection
  toggleDetectionBtn.addEventListener('click', toggleDetection);

  // ปุ่ม Download (mock)
  downloadBtn.addEventListener('click', () => {
    alert('ดาวน์โหลดวิดีโอ (mock)');
  });

  // Filter logs
  logAllBtn.addEventListener('click', () => {
    renderLogs('all');
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    logAllBtn.classList.add('active');
  });
  logCBtn.addEventListener('click', () => {
    renderLogs('fraud');
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    logCBtn.classList.add('active');
  });
  logSBtn.addEventListener('click', () => {
    renderLogs('suspicious');
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    logSBtn.classList.add('active');
  });
  logNCBtn.addEventListener('click', () => {
    renderLogs('normal');
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    logNCBtn.classList.add('active');
  });

  // init
  renderLogs('all');
  updateSummary();
  
  // เริ่มต้นค้นหากล้องที่มีอยู่
  getCameraDevices().then(() => {
    console.log(`พบกล้อง ${availableCameras.length} ตัว`);
    if (availableCameras.length > 1) {
      switchCameraBtn.style.display = 'inline-block';
      addLog('normal', `พบกล้อง ${availableCameras.length} ตัว พร้อมใช้งาน`);
    } else if (availableCameras.length === 1) {
      switchCameraBtn.style.display = 'none';
      addLog('normal', 'พบกล้อง 1 ตัว');
    } else {
      switchCameraBtn.style.display = 'none';
      addLog('normal', 'ไม่พบกล้อง');
    }
  });
});
