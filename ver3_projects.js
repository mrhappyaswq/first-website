// Project descriptions supplied by Owen. Paths are relative to index.html.
const P = [
  {
    "id": "brake-light-pcb",
    "n": "Brake Light Circuit Board",
    "i": "cpu",
    "m": "cpu",
    "k": "Electronics · PCB Design",
    "d": "Using KiCad, designed a brake light PCB for Formula SAE. Selected LED package, driver, and other components to be used. Designed the circuit based on 12V power restrictions, FSAE competition safety rules, and limited room.",
    "g": [
      "KiCad",
      "PCB design",
      "Electronics"
    ],
    "photos": [
      {
        "src": "Images/projects/brake-light-pcb/brake-light-pcb-kicad-board-layout.jpg",
        "alt": "Brake light circuit board layout in KiCad",
        "caption": "Brake light circuit board layout in KiCad"
      },
      {
        "src": "Images/projects/brake-light-pcb/brake-light-pcb-manufactured-board.jpg",
        "alt": "Manufactured brake light circuit board",
        "caption": "Manufactured brake light circuit board"
      },
      {
        "src": "Images/projects/brake-light-pcb/brake-light-pcb-trace-layout-close-up.jpg",
        "alt": "Close-up of the brake light PCB traces and component layout",
        "caption": "Close-up of the brake light PCB traces and component layout"
      },
      {
        "src": "Images/projects/brake-light-pcb/brake-light-pcb-circuit-schematic.jpg",
        "alt": "Brake light circuit schematic in KiCad",
        "caption": "Brake light circuit schematic in KiCad"
      }
    ]
  },
  {
    "id": "drone",
    "n": "Quadcopter Drone",
    "i": "drone",
    "m": "drone",
    "k": "Hardware · In Progress",
    "d": "Designed and built a quadcopter drone. This project is what I am working on right now. So far I finished the design, got the parts, soldered the components together, did a motor test, and set up remote control. Now I am working on the initial flight test, then after that I will implement GPS coordinate waypoint navigation.",
    "g": [
      "Design",
      "Soldering",
      "Flight testing",
      "GPS"
    ],
    "photos": [
      {
        "src": "Images/projects/drone/drone-owen-soldering-quadcopter.jpg",
        "alt": "Owen soldering the electronics on his quadcopter drone",
        "caption": "Building my quadcopter: soldering the electronics"
      }
    ]
  },
  {
    "id": "risc-v-cpu",
    "n": "RISC-V CPU",
    "i": "cpu",
    "m": "cpu",
    "k": "Digital Logic · Architecture",
    "d": "I followed along with the free version of the Linux Foundation's CPU course, where I built a basic RISC-V CPU with a PC, IMEM, decoder, ALU, register file, and jump/branch instructions. This taught me about Verilog and TL-Verilog, as well as CPU architecture.",
    "f": "Put the CPU on a Nano FPGA board?",
    "g": [
      "RISC-V",
      "Verilog",
      "TL-Verilog"
    ],
    "photos": []
  },
  {
    "id": "northstar",
    "n": "NorthStar To-Do App",
    "i": "north",
    "m": "phone",
    "k": "Swift · macOS",
    "d": "Used the Swift programming language to make a recursive to-do list app, allowing for deeply nested tasks. Favoriting a task will put the task in the menu bar of the Mac so it's always in view. I published this to the Mac App Store. This project taught me user design and rules compliance (to upload to the store).",
    "link": "https://apps.apple.com/us/app/northstar-focus-tool/id6746905176?mt=12",
    "g": [
      "Swift",
      "macOS",
      "Mac App Store"
    ],
    "photos": [
      {
        "src": "Images/projects/northstar/northstar-mac-app-store-listing.jpg",
        "alt": "NorthStar: Focus Tool listing on the Mac App Store.",
        "caption": "NorthStar: Focus Tool listing on the Mac App Store"
      },
      {
        "src": "Images/projects/northstar/northstar-nested-tasks-and-favorites.jpg",
        "alt": "NorthStar recursive task list with nested tasks and favorite stars.",
        "caption": "NorthStar recursive task list with nested tasks and favorite stars"
      },
      {
        "src": "Images/projects/northstar/northstar-app-settings.jpg",
        "alt": "NorthStar settings for appearance and task behavior.",
        "caption": "NorthStar settings for appearance and task behavior"
      }
    ]
  },
  {
    "id": "rtk-gps",
    "n": "RTK GPS",
    "i": "gps",
    "m": "car",
    "k": "Formula SAE · Data Acquisition (DAQ)",
    "d": "To increase the precision of the GPS on Formula SAE’s car, I implemented a new system using RTK. This highly accurate GPS was used to validate other sensors, which gave us the vehicle’s speed and acceleration. The whole system consisted of a Raspberry Pi 5, a UM981 RTK module, and a CRTN base station. The base station and the UM981 would receive the same satellite signals, then the Raspberry Pi would be connected to the internet and receive correctional data from the base station. This data was then sent to the UM981 via UART, then the UM981 outputted corrected GPS frames. Those frames would go back to the Raspberry Pi, then get converted to CAN frames, which were then sent over CAN lines to the vehicle’s ECU.",
    "g": ["C++", "GNSS", "NTRIP", "GGA", "UART", "CAN"],
    "photos": [
      {
        "src": "Images/projects/formula-sae/formula-sae-rtk-gps-gnss-trajectory-monitor-02.jpg",
        "alt": "Live GNSS plot without RTK showing a wandering blue trace and a 2.5 m scale bar",
        "caption": "Without RTK, the position wandered several meters. The scale bar represents 2.5 m.",
        "shortLabel": "Without RTK · 2.5 m scale"
      },
      {
        "src": "Images/projects/formula-sae/formula-sae-rtk-gps-gnss-trajectory-5cm-scale.png",
        "alt": "Live GNSS plot with RTK showing a tight cluster of blue position samples and a 5 cm scale bar",
        "caption": "With RTK, the positions stay within a few centimeters. The scale bar now represents 5 cm.",
        "shortLabel": "With RTK · 5 cm scale"
      }
    ]
  },
  {
    "id": "weather-station",
    "n": "ESP32 Weather Station",
    "i": "wx",
    "m": "wx",
    "k": "Embedded Systems · Sensors",
    "d": "I designed and built a weather station using an ESP32 with C++. I programmed the ESP32 to host its own Wi-Fi network to display live sensor data, as well as a graph showing the temperature over time. It also shows the readings on an LCD screen.",
    "f": "I want to make it fully self-powered with a solar panel and a LiPo battery, so it can run outdoors without being plugged in.",
    "g": [
      "ESP32",
      "C++",
      "Wi-Fi",
      "LCD"
    ],
    "photos": []
  },
  {
    "id": "ps2-keyboard",
    "n": "PS/2 Keyboard Emulator",
    "i": "kb",
    "m": "kb",
    "k": "Arduino · Electronics",
    "d": "To recalibrate my car's body control module, I needed to use an old Windows 7 computer that only accepted old PS/2-style keyboards. I built a temporary emulator with an Arduino and a stripped PS/2 adapter that turns my laptop's keystrokes into PS/2 signals. Another challenge was sending key combinations, since my laptop would intercept them before they reached the Arduino. I solved this with a custom system where I type a short code that the Arduino decodes.",
    "g": [
      "Arduino",
      "PS/2",
      "Serial communication"
    ],
    "photos": [
      {
        "src": "Images/projects/ps2-keyboard/ps2-keyboard-arduino-emulator-wiring.jpg",
        "alt": "Arduino connected to the computer and PS/2 adapter wiring",
        "caption": "Arduino PS/2 keyboard emulator: adapter wiring and laptop connection"
      }
    ]
  },
  {
    "id": "led-lamp",
    "n": "Mirrored LED Lamp",
    "i": "dodeca",
    "m": "rhomb",
    "k": "Arduino · Lighting",
    "d": "I made this as a birthday gift for my girlfriend. I used an Arduino to control individually addressable LEDs and put them in an enclosure I made with a mirror finish so the lights bounce around internally. I also gave it several lighting modes that you can switch between with the press of a button. This project also gave me a lot of soldering experience.",
    "g": [
      "Arduino",
      "Addressable LEDs",
      "Soldering"
    ],
    "photos": [
      {
        "src": "Images/projects/led-lamp/led-lamp-blue-cube-lit-room.jpg",
        "alt": "Mirrored cube illuminated blue with its enclosure visible",
        "caption": "Mirrored cube illuminated blue with its enclosure visible"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-blue-cube-close.jpg",
        "alt": "Close view of blue LED reflections inside the cube",
        "caption": "Close view of blue LED reflections inside the cube"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-blue-cube-front.jpg",
        "alt": "Front corner view of the blue illuminated mirrored cube",
        "caption": "Front corner view of the blue illuminated mirrored cube"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-blue-cube-wide.jpg",
        "alt": "Wide desk view of the blue illuminated cube",
        "caption": "Wide desk view of the blue illuminated cube"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-blue-dark-room-01.jpg",
        "alt": "Blue mirrored LED lamp tilted on a desk in a dark room",
        "caption": "Blue mirrored LED lamp tilted on a desk in a dark room"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-blue-dark-room-02.jpg",
        "alt": "Closer view of the lamp glowing blue in a dark room",
        "caption": "Closer view of the lamp glowing blue in a dark room"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-blue-infinity-close.jpg",
        "alt": "Close view looking into the blue infinity mirror reflections",
        "caption": "Close view looking into the blue infinity mirror reflections"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-led-strip-layout.jpg",
        "alt": "Addressable LED strips arranged on the lamp enclosure template",
        "caption": "Addressable LED strips arranged on the lamp enclosure template"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-mirrored-panel-assembly.jpg",
        "alt": "Assembling the mirrored enclosure and LED strips",
        "caption": "Assembling the mirrored enclosure and LED strips"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-multicolor-infinity-reflections.jpg",
        "alt": "Close view of red and blue LEDs repeating inside the mirrored lamp",
        "caption": "Close view of red and blue LEDs repeating inside the mirrored lamp"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-handheld-01.jpg",
        "alt": "Handheld mirrored LED lamp with purple lighting",
        "caption": "Handheld mirrored LED lamp with purple lighting"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-handheld-02.jpg",
        "alt": "Alternate angle of the purple illuminated mirrored lamp",
        "caption": "Alternate angle of the purple illuminated mirrored lamp"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-handheld-03.jpg",
        "alt": "Mirrored lamp tilted to show the repeating purple LED reflections",
        "caption": "Mirrored lamp tilted to show the repeating purple LED reflections"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-overhead-01.jpg",
        "alt": "Overhead view of the purple mirrored lamp on a desk",
        "caption": "Overhead view of the purple mirrored lamp on a desk"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-overhead-02.jpg",
        "alt": "Alternate overhead view of the purple mirrored lamp",
        "caption": "Alternate overhead view of the purple mirrored lamp"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-overhead-03.jpg",
        "alt": "Purple mirrored lamp with repeated LED reflections seen from above",
        "caption": "Purple mirrored lamp with repeated LED reflections seen from above"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-red-finished-01.jpg",
        "alt": "Finished mirrored LED lamp glowing purple with red and white lights",
        "caption": "Finished mirrored LED lamp glowing purple with red and white lights"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-purple-red-finished-02.jpg",
        "alt": "Front view of the finished lamp in a purple and red lighting mode",
        "caption": "Front view of the finished lamp in a purple and red lighting mode"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-red-infinity-close.jpg",
        "alt": "Close view of repeating red LED reflections inside the lamp",
        "caption": "Close view of repeating red LED reflections inside the lamp"
      },
      {
        "src": "Images/projects/led-lamp/led-lamp-workbench-assembly.jpg",
        "alt": "Mirrored LED lamp enclosure and wiring during assembly on a workbench",
        "caption": "Mirrored LED lamp enclosure and wiring during assembly on a workbench"
      }
    ]
  },
  {
    "id": "car-finder",
    "n": "Car Buying Assistant",
    "i": "car",
    "m": "car",
    "k": "Python · Automation",
    "d": "To help me buy a car, I used Python to write a program that searches online for cars, then compares their price to the true value (using KBB), then lastly sends notifications to my phone for the good deals. I also added filtering for looking for a specific car, as well as anti-scam detection (there are lots of scams on Facebook Marketplace). This project taught me a lot about web scraping and working with web requests.",
    "g": [
      "Python",
      "Web scraping",
      "Notifications"
    ],
    "photos": [
      {
        "src": "Images/projects/car-finder/car-finder-phone-deal-alerts.jpg",
        "alt": "Phone notifications listing car deals found by the car buying assistant.",
        "caption": "Phone notifications listing car deals found by the car buying assistant"
      },
      {
        "src": "Images/projects/car-finder/car-finder-python-search-code.jpg",
        "alt": "Python source code for searching car listings and comparing prices.",
        "caption": "Python source code for searching car listings and comparing prices"
      }
    ]
  },
  {
    "id": "stock-neural-network",
    "n": "Stock Trading Neural Network",
    "i": "cpu",
    "m": "cpu",
    "k": "Python · Machine Learning",
    "d": "My first big coding project was making a virtual environment to train a neural network. I used YouTube videos to learn Python, and built a virtual environment with real stock data. Then I used NeuroEvolution of Augmenting Topologies (NEAT) in my virtual environment to trade stocks. In the end, it did not make me a million dollars, but it did teach me a lot about coding.",
    "g": [
      "Python",
      "NEAT",
      "Simulation"
    ],
    "photos": [
      {
        "src": "Images/projects/stock-neural-network/stock-neural-network-trading-simulation-01.jpg",
        "alt": "Stock trading simulation showing the neural network training environment",
        "caption": "Stock trading simulation showing the neural network training environment"
      },
      {
        "src": "Images/projects/stock-neural-network/stock-neural-network-gme-price-analysis.jpg",
        "alt": "GME stock price chart with predicted minimum and maximum values",
        "caption": "GME stock price chart with predicted minimum and maximum values"
      },
      {
        "src": "Images/projects/stock-neural-network/stock-neural-network-trading-simulation-02.jpg",
        "alt": "Neural network stock trading simulation on a monitor",
        "caption": "Neural network stock trading simulation on a monitor"
      },
      {
        "src": "Images/projects/stock-neural-network/stock-neural-network-performance-dashboard-01.jpg",
        "alt": "Trading simulation with a balance history graph and performance pie chart",
        "caption": "Trading simulation with a balance history graph and performance pie chart"
      },
      {
        "src": "Images/projects/stock-neural-network/stock-neural-network-performance-dashboard-02.jpg",
        "alt": "Close view of the stock trading simulation performance graphs",
        "caption": "Close view of the stock trading simulation performance graphs"
      }
    ]
  },
  {
    "id": "eagle-scout",
    "n": "Eagle Scout Planter Boxes",
    "i": "eagle",
    "m": "eagle",
    "k": "Community · Leadership",
    "d": "For my Eagle Scout project, I helped a local church that grows vegetables to feed people in need. Their planter boxes were 20 years old and falling apart, so I led the build of three new ones designed to last. After the first boxes were in place, other scouts followed and began replacing the rest as their own Eagle projects.",
    "g": [
      "Leadership",
      "Planning",
      "Construction"
    ],
    "photos": [
      {
        "src": "Images/projects/eagle-scout/eagle-scout-after-new-planter-completed.jpg",
        "alt": "New dark red planter box built for the church garden.",
        "caption": "After: completed replacement planter",
        "shortLabel": "After · New planter"
      },
      {
        "src": "Images/projects/eagle-scout/eagle-scout-after-new-planters-volunteers.jpg",
        "alt": "Scouts working with soil in the new dark red replacement boxes.",
        "caption": "After: filling the new planters",
        "shortLabel": "After · New planters"
      },
      {
        "src": "Images/projects/eagle-scout/eagle-scout-before-old-planter-garden.jpg",
        "alt": "Vegetables growing in an aging lighter wood planter box.",
        "caption": "Before: old planter awaiting replacement",
        "shortLabel": "Before · Old planter"
      },
      {
        "src": "Images/projects/eagle-scout/eagle-scout-before-old-planter-damaged-corner.jpg",
        "alt": "Split, separating corner of an old lighter wood planter box.",
        "caption": "Before: failing corner on an old planter",
        "shortLabel": "Before · Damaged corner"
      }
    ]
  },
  {
    "id": "swift-apps",
    "n": "Personal Swift Apps",
    "i": "app",
    "m": "phone",
    "k": "Swift · Personal Tools",
    "d": "Designed several smaller Swift apps such as a workout tracker, goal and deadline tracker, routine tracker, and photo tracker (lots of trackers!). These are smaller apps I made with AI after the normal apps started charging subscriptions. These apps are not on the App Store.",
    "g": [
      "Swift",
      "App design",
      "Personal tools"
    ],
    "photos": [
      {
        "src": "Images/projects/swift-apps/swift-apps-routine-tracker.jpg",
        "alt": "Routine tracker app showing morning, afternoon, and night routines",
        "caption": "Routine tracker app showing morning, afternoon, and night routines"
      },
      {
        "src": "Images/projects/swift-apps/swift-apps-outline-goal-dashboard.jpg",
        "alt": "Outline goal tracker dashboard showing goals and progress.",
        "caption": "Outline goal tracker dashboard showing goals and progress"
      },
      {
        "src": "Images/projects/swift-apps/swift-apps-outline-goal-milestones.jpg",
        "alt": "Outline goal tracker displaying nested milestones and subtasks.",
        "caption": "Outline goal tracker displaying nested milestones and subtasks"
      },
      {
        "src": "Images/projects/swift-apps/swift-apps-outline-daily-schedule.jpg",
        "alt": "Outline daily schedule showing color-coded time blocks.",
        "caption": "Outline daily schedule showing color-coded time blocks"
      },
      {
        "src": "Images/projects/swift-apps/swift-apps-outline-monthly-calendar.jpg",
        "alt": "Outline monthly calendar with daily goal completion marks.",
        "caption": "Outline monthly calendar with daily goal completion marks"
      },
      {
        "src": "Images/projects/swift-apps/swift-apps-outline-weekly-schedule.jpg",
        "alt": "Outline weekly schedule showing tasks for each day.",
        "caption": "Outline weekly schedule showing tasks for each day"
      }
    ]
  },
  {
    "id": "pc-build",
    "n": "My First PC Build",
    "i": "pc",
    "m": "pc",
    "k": "Hardware · Computers",
    "d": "My first project was building a PC when I was 15. This sparked my interest in computers and electronics. I selected parts compatible with each other, and had to work on a tight budget. It also taught me about computer hardware, what each part does, and how they form a complete system.",
    "g": [
      "Part selection",
      "Budgeting",
      "Assembly"
    ],
    "photos": []
  }
];
const SKILLS = [
  { name: "Embedded firmware", projects: ["weather-station", "ps2-keyboard", "led-lamp"] },
  { name: "Electronics & prototyping", projects: ["brake-light-pcb", "drone", "rtk-gps", "led-lamp", "pc-build"] },
  { name: "Digital logic", projects: ["risc-v-cpu"] },
  { name: "Swift app development", projects: ["northstar", "swift-apps"] },
  { name: "Python & automation", projects: ["car-finder", "stock-neural-network"] },
  { name: "Project leadership", projects: ["eagle-scout"] }
];
const A = {
  "n": "Formula SAE",
  "photos": [
    {
      "src": "Images/projects/formula-sae/formula-sae-race-car-outdoors.jpg",
      "alt": "Formula SAE race car with exposed rear electronics and drivetrain",
      "label": "Formula SAE",
      "caption": "Formula SAE race car with exposed rear electronics and drivetrain"
    },
    {
      "src": "Images/projects/formula-sae/formula-sae-race-car-workshop.jpg",
      "alt": "Formula SAE race car being worked on in the team workshop",
      "label": "Formula SAE",
      "caption": "Formula SAE race car being worked on in the team workshop"
    }
  ]
};
