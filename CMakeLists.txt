cmake_minimum_required(VERSION 3.25)
project(efootball36027 LANGUAGES C CXX)
if(NOT XSDK)
    message(FATAL_ERROR "Configure this project with the xenosworks/xsdk CMake toolchain.")
endif()
add_executable(efootball36027 src/main.cpp)
set_target_properties(efootball36027 PROPERTIES
    CXX_STANDARD 17
    CXX_STANDARD_REQUIRED ON
    CXX_EXTENSIONS ON
)
target_compile_options(efootball36027 PRIVATE -O2 -Wall -Wextra -Wno-unused-parameter)
xsdk_add_shaders(efootball36027 src/efootball.vert src/efootball.frag)
xsdk_add_xex(efootball36027 TITLE_ID 0x65663336 NAME "eFootball 36027" VERSION 0.1.0.0)
