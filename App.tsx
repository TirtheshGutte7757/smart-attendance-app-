import React, { useState, useEffect, useCallback } from 'react';
import LoginScreen from './components/LoginScreen';
import SignupScreen from './components/SignupScreen';
import TeacherDashboard from './components/TeacherDashboard';
import StudentDashboard from './components/StudentDashboard';
import ParentDashboard from './components/ParentDashboard';
import { BackgroundGradient } from './components/ui/BackgroundGradient';
import useLocalStorage from './hooks/useLocalStorage';
import { User, UserRole, Student, LearningPath, LeaveApplication, AttendanceRecord } from './types';
import { MOCK_USERS, MOCK_STUDENTS } from './data/mockData';
import AttendanceWarningScreen from './components/AttendanceWarningScreen';
import useIdleTimer from './hooks/useIdleTimer';
import IdleTimeoutModal from './components/IdleTimeoutModal';

const IDLE_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const IDLE_PROMPT_MS = 1 * 60 * 1000;  // 1 minute before timeout

const App: React.FC = () => {
  const [currentUser, setCurrentUser] = useLocalStorage<User | null>('currentUser', null);
  const [users, setUsers] = useLocalStorage<User[]>('users-list', MOCK_USERS);
  const [students, setStudents] = useLocalStorage<Student[]>('students-list', MOCK_STUDENTS);
  const [leaveApplications, setLeaveApplications] = useLocalStorage<LeaveApplication[]>('leave-applications', []);

  const [isLoginView, setIsLoginView] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isIdlePromptVisible, setIsIdlePromptVisible] = useState(false);

  const clearAuthError = () => setAuthError(null);

  // Effect to automatically block students with low attendance upon login.
  // This only adds a block reason; it never automatically unblocks a student.
  useEffect(() => {
    if (currentUser?.role === UserRole.Student) {
        const studentIndex = students.findIndex(s => s.id === currentUser.id);
        if (studentIndex === -1) return;
        
        const studentData = students[studentIndex];
        const totalClasses = studentData.attendance.length;
        const presentClasses = studentData.attendance.filter(a => a.status === 'Present').length;
        const attendancePercentage = totalClasses > 0 ? (presentClasses / totalClasses) * 100 : 100;
        const isLowAttendance = attendancePercentage < 75;

        if (isLowAttendance) {
            let needsUpdate = false;
            const updatedStudent = { ...studentData };
            
            if (!updatedStudent.isAccessBlocked) {
                updatedStudent.isAccessBlocked = true;
                updatedStudent.blockReason = 'Low Attendance';
                needsUpdate = true;
            } else if (updatedStudent.blockReason === 'Behaviour Issue') {
                updatedStudent.blockReason = 'Attendance & Behaviour';
                needsUpdate = true;
            }
            
            if (needsUpdate) {
                const newStudents = [...students];
                newStudents[studentIndex] = updatedStudent;
                setStudents(newStudents);
            }
        }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]); // Run ONLY on login to prevent loops
  
  const handleLogout = useCallback(() => {
    setIsIdlePromptVisible(false);
    setCurrentUser(null);
  }, [setCurrentUser]);

  const { reset: resetIdleTimer } = useIdleTimer({
    onIdle: handleLogout,
    onPrompt: () => setIsIdlePromptVisible(true),
    idleTime: IDLE_TIMEOUT_MS,
    promptTime: IDLE_PROMPT_MS,
    isEnabled: !!currentUser, // Only run the timer when a user is logged in
  });

  const handleStayLoggedIn = () => {
    setIsIdlePromptVisible(false);
    resetIdleTimer();
  };


  const handleLogin = (email: string, pass: string) => {
    const user = users.find(u => u.email === email && u.password === pass);
    if (user) {
      setCurrentUser(user);
      setAuthError(null);
    } else {
      setAuthError('Invalid email or password.');
    }
  };
  
  const handleSocialLogin = (role: UserRole) => {
    const user = users.find(u => u.role === role);
    if (user) {
      setCurrentUser(user);
      setAuthError(null);
    } else {
      setAuthError(`No mock user found for role: ${role}`);
    }
  }

  const handleProviderLogin = (identifier: string, type: 'email' | 'mobile') => {
    const user = type === 'email'
      ? users.find(u => u.email === identifier)
      : users.find(u => u.mobile === identifier);

    if (user) {
      setCurrentUser(user);
      setAuthError(null);
    } else {
      setAuthError('User not found.');
    }
  };

  const handleSignup = (details: { name: string, email: string, role: UserRole, password: string, childEmail?: string, registeredPhotoUrl: string }) => {
    if (users.find(u => u.email === details.email)) {
      setAuthError('An account with this email already exists.');
      setIsLoginView(true);
      return;
    }
    
    const newUserId = `user-${Date.now()}`;
    const newUser: User = {
      id: newUserId,
      name: details.name,
      email: details.email,
      role: details.role,
      password: details.password,
      registeredPhotoUrl: details.registeredPhotoUrl,
      enableScanOnLogin: false,
    };

    if (newUser.role === UserRole.Student) {
      // Create a new student with some default mock data for a better demo experience
      const defaultStudentDataTemplate = MOCK_STUDENTS[0];
      const newStudent: Student = {
        id: newUser.id,
        name: newUser.name,
        rollNumber: `S${Math.floor(Math.random() * 900) + 100}`,
        department: defaultStudentDataTemplate.department,
        attendance: [], // Start with empty attendance
        learningPath: null,
        isAccessBlocked: false,
        behaviourStatus: 'Good',
        blockReason: null,
        progress: [],
      };
      setStudents([...students, newStudent]);
    } else if (newUser.role === UserRole.Parent) {
      if (!details.childEmail) {
        setAuthError("Please provide your child's email to create a parent account.");
        return;
      }
      const childUser = users.find(u => u.email === details.childEmail && u.role === UserRole.Student);
      if (!childUser) {
        setAuthError(`No student account found with the email: ${details.childEmail}. Please verify the email.`);
        return;
      }
      // Link parent to child
      newUser.childId = childUser.id;
    }
    
    setUsers([...users, newUser]);
    setCurrentUser(newUser);
    setAuthError(null);
  };


  const handleUpdateUser = (updatedUser: User) => {
    const newUsers = users.map(u => u.id === updatedUser.id ? updatedUser : u);
    setUsers(newUsers);
    if (currentUser?.id === updatedUser.id) {
        setCurrentUser(updatedUser);
    }
  };
  
  const handleApplyForLeave = (applicationData: Omit<LeaveApplication, 'id' | 'status' | 'applicationDate'>) => {
    const newApplication: LeaveApplication = {
      ...applicationData,
      id: `leave-${Date.now()}`,
      status: 'Pending',
      applicationDate: new Date().toISOString(),
    };
    setLeaveApplications(prev => [...prev, newApplication]);
  };

  const handleUpdateLeaveStatus = (applicationId: string, status: 'Approved' | 'Rejected', teacherComment?: string) => {
    const applicationIndex = leaveApplications.findIndex(app => app.id === applicationId);
    if (applicationIndex === -1) return;

    const application = leaveApplications[applicationIndex];
    const updatedApplication = { ...application, status, teacherComment };

    const newApplications = [...leaveApplications];
    newApplications[applicationIndex] = updatedApplication;
    setLeaveApplications(newApplications);

    // If leave is approved, update the student's attendance record.
    if (status === 'Approved') {
        const studentIndex = students.findIndex(s => s.id === application.studentId);
        if (studentIndex === -1) return;

        const studentToUpdate = { ...students[studentIndex] };
        let newAttendanceRecords: AttendanceRecord[] = [...studentToUpdate.attendance];
        
        const teacher = users.find(u => u.role === UserRole.Teacher);
        
        const startDate = new Date(application.startDate);
        const endDate = new Date(application.endDate);
        
        // Loop through each day in the leave period without mutating the original date objects
        for (let d = new Date(startDate); d <= endDate; d.setDate(d.getDate() + 1)) {
            const dateString = d.toISOString().split('T')[0];
            const hasLeaveRecordForDay = newAttendanceRecords.some(
                rec => rec.date === dateString && rec.subject === 'On Approved Leave'
            );

            // Add a special attendance record to mark the approved leave
            if (!hasLeaveRecordForDay) {
                const leaveRecord: AttendanceRecord = {
                    date: dateString,
                    subject: 'On Approved Leave',
                    teacherName: teacher?.name || 'System',
                    timestamp: 'All Day',
                    status: 'Present',
                };
                newAttendanceRecords.push(leaveRecord);
            }
        }

        studentToUpdate.attendance = newAttendanceRecords;
        const newStudents = [...students];
        newStudents[studentIndex] = studentToUpdate;
        setStudents(newStudents);
    }
  };


  const renderDashboard = () => {
    if (!currentUser) return null;

    if (currentUser.role === UserRole.Student) {
        const studentData = students.find(s => s.id === currentUser.id);
        if (studentData) {
          const hasActivePass = studentData.temporaryAccessExpires && studentData.temporaryAccessExpires > Date.now();
          if (studentData.isAccessBlocked && !hasActivePass) {
            return <AttendanceWarningScreen onLogout={handleLogout} />;
          }
        }
    }

    switch (currentUser.role) {
      case UserRole.Teacher:
        return <TeacherDashboard 
            user={currentUser} 
            onLogout={handleLogout} 
            students={students} 
            setStudents={setStudents} 
            onUpdateUser={handleUpdateUser} 
            leaveApplications={leaveApplications}
            onUpdateLeaveStatus={handleUpdateLeaveStatus}
        />;
      case UserRole.Student:
        const studentData = students.find(s => s.id === currentUser.id);
        if (!studentData) {
            return (
              <div className="flex flex-col items-center justify-center h-screen text-white">
                <h2 className="text-2xl text-red-400">Error: Could not load student data.</h2>
                <p className="text-gray-400">Please try logging out and back in, or contact support.</p>
                <button onClick={handleLogout} className="mt-4 px-4 py-2 bg-red-600 rounded">Logout</button>
              </div>
            );
        }
        return <StudentDashboard
            user={currentUser}
            onLogout={handleLogout}
            studentData={studentData}
            onPlanUpdate={(learningPath) => {
                setStudents(students.map(s => s.id === currentUser.id ? { ...s, learningPath } : s));
            }}
            onUpdateUser={handleUpdateUser}
            leaveApplications={leaveApplications.filter(app => app.studentId === currentUser.id)}
            onApplyForLeave={handleApplyForLeave}
        />;
      case UserRole.Parent:
         const childData = students.find(s => s.id === currentUser.childId);
        if (!childData) {
            return (
              <div className="flex flex-col items-center justify-center h-screen text-white">
                <h2 className="text-2xl text-red-400">Error: Could not find linked child data.</h2>
                <p className="text-gray-400">Please contact support to link your account to your child.</p>
                <button onClick={handleLogout} className="mt-4 px-4 py-2 bg-red-600 rounded">Logout</button>
              </div>
            );
        }
        return <ParentDashboard user={currentUser} onLogout={handleLogout} childData={childData} onUpdateUser={handleUpdateUser} />;
      default:
        return (
          <div className="flex flex-col items-center justify-center h-screen">
            <h2 className="text-2xl text-red-400">Error: Unknown user role.</h2>
            <button onClick={handleLogout} className="mt-4 px-4 py-2 bg-red-600 rounded">Logout</button>
          </div>
        );
    }
  };

  return (
    <div className="bg-gray-900 text-gray-100 font-sans">
       <IdleTimeoutModal
        isOpen={isIdlePromptVisible}
        onClose={handleStayLoggedIn}
        onLogout={handleLogout}
        countdownTime={IDLE_PROMPT_MS}
      />
      <BackgroundGradient>
        {currentUser ? (
          renderDashboard()
        ) : isLoginView ? (
          <LoginScreen
            onLogin={handleLogin}
            onSwitchToSignup={() => { setIsLoginView(false); setAuthError(null); }}
            onProviderLogin={handleProviderLogin}
            error={authError}
            onClearError={clearAuthError}
            users={users}
          />
        ) : (
          <SignupScreen
            onSignup={handleSignup}
            onSwitchToLogin={() => { setIsLoginView(true); setAuthError(null); }}
            onSocialLogin={handleSocialLogin}
            error={authError}
          />
        )}
      </BackgroundGradient>
    </div>
  );
};

export default App;